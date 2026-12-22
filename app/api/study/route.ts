import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  MAX_NOTES_LENGTH,
  extractJsonText,
  mapThinkingChoiceToApiLevel,
  normalizeStudyMode,
  normalizeThinkingChoice,
  parseAndValidateStudyKit,
  sanitizeGroundingSources,
  validateTextNotes,
  validateUploadedImage,
} from '@/lib/study-utils';
import type { StudyMode } from '@/lib/study-types';

export const runtime = 'nodejs';
export const maxDuration = 120;

const STUDY_KIT_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short, descriptive topic title inferred from the notes (4 to 8 words).',
    },
    subject: {
      type: 'string',
      description: 'Academic subject area (e.g., Biology, World History, Chemistry, Literature).',
    },
    summary: {
      type: 'array',
      description: '3 to 5 concise, high-signal bullet-point takeaways capturing the essential ideas.',
      items: { type: 'string' },
    },
    keyTerms: {
      type: 'array',
      description: '4 to 6 important vocabulary terms or concepts with crisp 1-sentence definitions.',
      items: {
        type: 'object',
        properties: {
          term: { type: 'string' },
          definition: { type: 'string' },
        },
        required: ['term', 'definition'],
      },
    },
    flashcards: {
      type: 'array',
      description: 'Exactly 5 active-recall flashcards covering the most testable facts and relationships.',
      items: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'Clear question or concept prompt for the front of the flashcard.',
          },
          answer: {
            type: 'string',
            description: 'Concise, accurate answer for the back of the flashcard (1 to 3 sentences).',
          },
          hint: {
            type: 'string',
            description: 'Short optional memory cue or clue without giving away the entire answer.',
          },
        },
        required: ['question', 'answer', 'hint'],
      },
    },
    quiz: {
      type: 'array',
      description: 'Exactly 5 multiple-choice questions with 4 plausible options each.',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          options: {
            type: 'array',
            description: 'Exactly 4 distinct answer choices.',
            items: { type: 'string' },
          },
          correctIndex: {
            type: 'integer',
            description: 'Zero-based index (0, 1, 2, or 3) of the single correct option.',
          },
          explanation: {
            type: 'string',
            description: 'Clear 1 to 2 sentence explanation of why the correct option is right.',
          },
        },
        required: ['question', 'options', 'correctIndex', 'explanation'],
      },
    },
    studyPlan: {
      type: 'array',
      description: 'Exactly 3 bite-sized, sequential study steps a high school student can finish in one sitting.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short action-oriented step title.' },
          durationMinutes: {
            type: 'integer',
            description: 'Realistic duration in minutes between 3 and 20.',
          },
          action: {
            type: 'string',
            description: 'Concrete study instruction referencing the actual concepts from the notes.',
          },
          focusGoal: {
            type: 'string',
            description: 'Short takeaway goal for completing this step.',
          },
        },
        required: ['title', 'durationMinutes', 'action', 'focusGoal'],
      },
    },
  },
  required: ['title', 'subject', 'summary', 'keyTerms', 'flashcards', 'quiz', 'studyPlan'],
};

const SYSTEM_INSTRUCTION = [
  'You are StudySnap AI, a sharp and supportive high school tutor.',
  'Convert the student’s raw class notes or photo of textbook/notebook pages into an accurate, exam-ready study kit.',
  'Rules:',
  '- Ground every single fact, term, flashcard, quiz question, and study step strictly in the provided notes or image.',
  '- If an image contains handwritten or printed notes, carefully transcribe and interpret the content before generating the study kit.',
  '- Produce between 3 and 5 concise summary takeaways (no filler).',
  '- Produce exactly 5 flashcards designed for active recall with crisp hints.',
  '- Produce exactly 5 multiple-choice quiz questions with exactly 4 plausible, distinct options each and a verified zero-based correctIndex (0-3). Vary correctIndex across questions rather than always picking 0.',
  '- Produce a realistic 3-step bite-sized study plan tailored specifically to the trickiest concepts in the notes.',
  '- Keep language clear, encouraging, and appropriate for high school students.',
  '- Output valid JSON matching the requested schema only.',
].join('\n');

function buildSystemInstruction(mode: StudyMode, useWebSearch: boolean): string {
  const modeGuidance =
    mode === 'exam'
      ? 'Mode: Exam Prep. Focus sharply on high-yield exam traps, distinctions, formulas, cause-and-effect chains, and challenging distractor options in the quiz.'
      : mode === 'simple'
      ? 'Mode: Simple (Explain Like I’m New). Use plain, crystal-clear everyday analogies, short sentences, zero unnecessary jargon, and gentle confidence-building hints.'
      : 'Mode: Balanced. Blend clear conceptual explanations with testable facts and practical active recall.';

  const groundingGuidance = useWebSearch
    ? 'Live Grounding: Google Search is enabled. Anchor the study kit in the student’s notes/image first, and use live web search whenever helpful to verify, update, or enrich recent events, dates, current statistics, policies, or scientific facts. If the notes ask about current/latest data, fetch accurate live facts via search before writing the JSON.'
    : 'Grounding: Strictly rely on the provided notes or image without assuming unverified external updates.';

  return [SYSTEM_INSTRUCTION, modeGuidance, groundingGuidance].join('\n');
}

function extractCitationsFromInteraction(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
    result?: unknown;
  }>;
}) {
  const rawSources: Array<{ url?: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              rawSources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    } else if (step.type === 'google_search_result' && Array.isArray(step.result)) {
      for (const entry of step.result) {
        if (entry && typeof entry === 'object') {
          const item = entry as { url?: unknown; title?: unknown };
          if (typeof item.url === 'string') {
            rawSources.push({
              url: item.url,
              title: typeof item.title === 'string' ? item.title : undefined,
            });
          }
        }
      }
    }
  }
  return sanitizeGroundingSources(rawSources, 10);
}

function extractErrorDetails(
  err: unknown,
  useWebSearch: boolean
): { status: number; message: string } {
  const errObj = err as { status?: number; code?: number; message?: string };
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : 'Unexpected server error.';
  const statusCode =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
      ? errObj.code
      : 500;

  if (rawMessage.includes('API_KEY_INVALID') || (statusCode === 400 && rawMessage.toLowerCase().includes('api key'))) {
    return {
      status: 401,
      message: 'The configured Gemini API key appears invalid. Please check GEMINI_API_KEY in your environment.',
    };
  }
  if (statusCode === 403 || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Permission was denied by the Gemini API. Please verify your API key has access enabled.',
    };
  }
  if (statusCode === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: useWebSearch
        ? 'Google Search grounding reached the quota or rate limit for your current API plan. Turn off Live Search to generate directly from your notes, or select a billing-enabled key in Settings > Secrets.'
        : 'Rate limit or quota exceeded for the Gemini API. Please wait a moment and try again, or try a lower thinking level.',
    };
  }
  if (statusCode === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: 'The Gemini model could not be reached. Please try again shortly.',
    };
  }

  return {
    status: 502,
    message: 'Could not generate a study kit right now. Please try again in a moment.',
  };
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          'GEMINI_API_KEY is not configured on the server. Add it to .env.local (for local runs) or Settings > Secrets, then restart the app.',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
  }

  const {
    notes,
    image,
    studyMode: rawStudyMode,
    thinkingChoice: rawThinkingChoice,
    useWebSearch: rawUseWebSearch,
  } = body as {
    notes?: unknown;
    image?: unknown;
    studyMode?: unknown;
    thinkingChoice?: unknown;
    useWebSearch?: unknown;
  };
  const studyMode = normalizeStudyMode(rawStudyMode);
  const thinkingChoice = normalizeThinkingChoice(rawThinkingChoice);
  const apiThinkingLevel = mapThinkingChoiceToApiLevel(thinkingChoice);
  const useWebSearch = typeof rawUseWebSearch === 'boolean' ? rawUseWebSearch : false;
  const hasNotes = typeof notes === 'string' && notes.trim().length > 0;
  const hasImage = image !== undefined && image !== null;

  if (!hasNotes && !hasImage) {
    return NextResponse.json(
      { error: 'Please paste class notes or upload a photo of your notes before generating.' },
      { status: 400 }
    );
  }

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: 'image/png' | 'image/jpeg' | 'image/webp'; data: string }
  > = [];

  if (hasImage) {
    const imageCheck = validateUploadedImage(image);
    if (!imageCheck.valid) {
      return NextResponse.json({ error: imageCheck.error }, { status: 400 });
    }
    inputBlocks.push({
      type: 'image',
      mime_type: imageCheck.value.mimeType,
      data: imageCheck.value.base64,
    });
  }

  if (hasNotes) {
    if (hasImage) {
      const caption = (notes as string).trim();
      if (caption.length > MAX_NOTES_LENGTH) {
        return NextResponse.json(
          { error: `Extra context must be under ${MAX_NOTES_LENGTH.toLocaleString()} characters.` },
          { status: 400 }
        );
      }
      inputBlocks.push({
        type: 'text',
        text: `Additional student context for the uploaded page:\n${caption}`,
      });
    } else {
      const textCheck = validateTextNotes(notes as string);
      if (!textCheck.valid) {
        return NextResponse.json({ error: textCheck.error }, { status: 400 });
      }
      inputBlocks.push({
        type: 'text',
        text: `Create a complete study kit from these class notes:\n\n${textCheck.value}`,
      });
    }
  } else {
    inputBlocks.push({
      type: 'text',
      text: 'Read the handwritten or printed notes in this photo and create a complete study kit from them. If the image is unreadable or contains no study content, explain clearly in the summary.',
    });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputBlocks,
        system_instruction: buildSystemInstruction(studyMode, useWebSearch),
        ...(useWebSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
        generation_config: {
          thinking_level: apiThinkingLevel,
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: STUDY_KIT_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Empty response received from Gemini.');
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(extractJsonText(rawText));
      } catch {
        throw new Error('Gemini returned malformed JSON. Please try generating again.');
      }

      const studyKit = parseAndValidateStudyKit(parsedJson);
      const sources = useWebSearch
        ? extractCitationsFromInteraction(
            interaction as {
              steps?: Array<{
                type?: string;
                content?: Array<{
                  type?: string;
                  annotations?: Array<{ type?: string; url?: string; title?: string }>;
                }>;
                result?: unknown;
              }>;
            }
          )
        : [];

      return NextResponse.json(
        {
          studyKit: {
            ...studyKit,
            thinkingChoice,
            webSearchUsed: useWebSearch,
            ...(sources.length > 0 ? { sources } : {}),
          },
        },
        { status: 200 }
      );
    } catch (err) {
      lastError = err;
      const errObj = err as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' ? errObj.status : 0;
      const isRetryable = status >= 500 || errObj?.message?.includes('Empty response');
      if (attempt < maxAttempts && isRetryable) {
        await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
        continue;
      }
      break;
    }
  }

  const details = extractErrorDetails(lastError, useWebSearch);
  const message =
    lastError instanceof Error &&
    (lastError.message.includes('Generated ') || lastError.message.includes('malformed JSON'))
      ? lastError.message
      : details.message;

  return NextResponse.json({ error: message }, { status: details.status });
}
