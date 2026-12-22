import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  MAX_NOTES_LENGTH,
  detectJsonProgress,
  extractJsonText,
  formatSseEvent,
  mapThinkingChoiceToApiLevel,
  normalizeStudyMode,
  normalizeThinkingChoice,
  parseAndValidateStudyKit,
  sanitizeGroundingSources,
  validateTextNotes,
  validateUploadedImage,
  validateUploadedPdf,
} from '@/lib/study-utils';
import type {
  ApiThinkingLevel,
  GenerationCounts,
  GenerationMeta,
  GenerationProgressEvent,
  GenerationStage,
  GroundingSource,
  StudyKit,
  StudyMode,
  ThinkingChoice,
} from '@/lib/study-types';

export const runtime = 'nodejs';
export const maxDuration = 180;

const MODEL_ID = 'gemini-helium' as const;
const SEARCH_QUOTA_FALLBACK_NOTICE =
  'Google Search reached the quota limit for this API key, so this kit was built directly from your notes with Gemini 4 Helium.';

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
  'Convert the student’s raw class notes, uploaded PDF document, .txt file, or photo of textbook/notebook pages into an accurate, exam-ready study kit.',
  'Rules:',
  '- Ground every single fact, term, flashcard, quiz question, and study step strictly in the provided notes, PDF document, or image.',
  '- If an image or PDF contains handwritten/printed notes, slides, diagrams, or dense textbook pages, carefully read and interpret all relevant content before generating the study kit.',
  '- Produce between 3 and 5 concise summary takeaways (no filler).',
  '- Produce exactly 5 flashcards designed for active recall with crisp hints.',
  '- Produce exactly 5 multiple-choice quiz questions with exactly 4 plausible, distinct options each and a verified zero-based correctIndex (0-3). Vary correctIndex across questions rather than always picking 0.',
  '- Produce a realistic 3-step bite-sized study plan tailored specifically to the trickiest concepts in the notes.',
  '- Keep language clear, encouraging, and appropriate for high school students.',
  '- Do not spawn sub-agents or perform multi-step tool loops.',
  '- Output valid JSON matching the requested schema only.',
].join('\n');

const STAGE_LABELS: Record<GenerationStage, string> = {
  preparing: 'Reading and validating your notes',
  searching: 'Running 1 live web search',
  thinking: 'Reasoning with Gemini 4 Helium',
  writing_summary: 'Writing key summary takeaways',
  writing_terms: 'Building key terms glossary',
  writing_flashcards: 'Writing 5 active-recall flashcards',
  writing_quiz: 'Drafting 5 quiz questions',
  writing_plan: 'Structuring 3-step study plan',
  validating: 'Checking accuracy and formatting',
};

function buildSystemInstruction(mode: StudyMode, useWebSearch: boolean): string {
  const modeGuidance =
    mode === 'exam'
      ? 'Mode: Exam Prep. Focus sharply on high-yield exam traps, distinctions, formulas, cause-and-effect chains, and challenging distractor options in the quiz.'
      : mode === 'simple'
      ? 'Mode: Simple (Explain Like I’m New). Use plain, crystal-clear everyday analogies, short sentences, zero unnecessary jargon, and gentle confidence-building hints.'
      : 'Mode: Balanced. Blend clear conceptual explanations with testable facts and practical active recall.';

  const groundingGuidance = useWebSearch
    ? [
        'Live Grounding Cap: Google Search is enabled with a STRICT LIMIT of AT MOST ONE (1) single search query total.',
        '- Anchor the study kit in the student’s notes/image first.',
        '- Only invoke google_search if verifying or updating live/time-sensitive facts genuinely helps.',
        '- Never execute more than 1 Google Search call, never chain follow-up searches, and never invoke sub-agents or extra tools.',
      ].join('\n')
    : 'Grounding: Strictly rely on the provided notes or image without external web searches.';

  return [SYSTEM_INSTRUCTION, modeGuidance, groundingGuidance].join('\n');
}

type CitationCandidate = { url?: string; title?: string };

function collectCitationsFromSteps(steps: unknown, bucket: CitationCandidate[]) {
  if (!Array.isArray(steps)) return;
  for (const rawStep of steps) {
    if (!rawStep || typeof rawStep !== 'object') continue;
    const step = rawStep as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
      result?: unknown;
    };
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block?.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann?.type === 'url_citation' && typeof ann.url === 'string') {
              bucket.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    } else if (step.type === 'google_search_result' && Array.isArray(step.result)) {
      for (const entry of step.result) {
        if (entry && typeof entry === 'object') {
          const item = entry as { url?: unknown; title?: unknown };
          if (typeof item.url === 'string') {
            bucket.push({
              url: item.url,
              title: typeof item.title === 'string' ? item.title : undefined,
            });
          }
        }
      }
    }
  }
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  if (!err) return false;
  const errObj = err as { status?: number; code?: number; message?: string };
  const statusCode =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
      ? errObj.code
      : 0;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message.toLowerCase() : '';
  return (
    statusCode === 429 ||
    rawMessage.includes('429') ||
    rawMessage.includes('resource_exhausted') ||
    rawMessage.includes('quota') ||
    rawMessage.includes('rate limit')
  );
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: number; code?: number; message?: string };
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : 'Unexpected server error.';
  const statusCode =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
      ? errObj.code
      : 500;

  if (
    rawMessage.includes('API_KEY_INVALID') ||
    (statusCode === 400 && rawMessage.toLowerCase().includes('api key'))
  ) {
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
  if (isQuotaOrRateLimitError(err)) {
    return {
      status: 429,
      message:
        'Rate limit or quota reached for this Gemini API key. Please wait a moment and try again, or try Low thinking.',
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

type ModelInputBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: 'image/png' | 'image/jpeg' | 'image/webp'; data: string }
  | { type: 'document'; mime_type: 'application/pdf'; data: string };

function buildInputBlocks(
  body: unknown
):
  | {
      ok: true;
      studyMode: StudyMode;
      thinkingChoice: ThinkingChoice;
      apiThinkingLevel: ApiThinkingLevel;
      useWebSearch: boolean;
      wantsStream: boolean;
      inputBlocks: ModelInputBlock[];
    }
  | { ok: false; status: number; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
  }

  const {
    notes,
    image,
    pdf,
    studyMode: rawStudyMode,
    thinkingChoice: rawThinkingChoice,
    useWebSearch: rawUseWebSearch,
    stream: rawStream,
  } = body as {
    notes?: unknown;
    image?: unknown;
    pdf?: unknown;
    studyMode?: unknown;
    thinkingChoice?: unknown;
    useWebSearch?: unknown;
    stream?: unknown;
  };

  const studyMode = normalizeStudyMode(rawStudyMode);
  const thinkingChoice = normalizeThinkingChoice(rawThinkingChoice);
  const apiThinkingLevel = mapThinkingChoiceToApiLevel(thinkingChoice);
  const useWebSearch = typeof rawUseWebSearch === 'boolean' ? rawUseWebSearch : false;
  const wantsStream = rawStream === true;
  const hasNotes = typeof notes === 'string' && notes.trim().length > 0;
  const hasImage = image !== undefined && image !== null;
  const hasPdf = pdf !== undefined && pdf !== null;

  if (hasImage && hasPdf) {
    return {
      ok: false,
      status: 400,
      error: 'Please upload either an image or a PDF document at a time.',
    };
  }

  if (!hasNotes && !hasImage && !hasPdf) {
    return {
      ok: false,
      status: 400,
      error: 'Please paste class notes or upload a PDF, .txt file, or photo before generating.',
    };
  }

  const inputBlocks: ModelInputBlock[] = [];

  if (hasImage) {
    const imageCheck = validateUploadedImage(image);
    if (!imageCheck.valid) {
      return { ok: false, status: 400, error: imageCheck.error };
    }
    inputBlocks.push({
      type: 'image',
      mime_type: imageCheck.value.mimeType,
      data: imageCheck.value.base64,
    });
  }

  if (hasPdf) {
    const pdfCheck = validateUploadedPdf(pdf);
    if (!pdfCheck.valid) {
      return { ok: false, status: 400, error: pdfCheck.error };
    }
    inputBlocks.push({
      type: 'document',
      mime_type: 'application/pdf',
      data: pdfCheck.value.base64,
    });
  }

  if (hasNotes) {
    if (hasImage || hasPdf) {
      const caption = (notes as string).trim();
      if (caption.length > MAX_NOTES_LENGTH) {
        return {
          ok: false,
          status: 400,
          error: `Extra context must be under ${MAX_NOTES_LENGTH.toLocaleString()} characters.`,
        };
      }
      inputBlocks.push({
        type: 'text',
        text: hasPdf
          ? `Additional student context for the uploaded PDF document:\n${caption}`
          : `Additional student context for the uploaded page:\n${caption}`,
      });
    } else {
      const textCheck = validateTextNotes(notes as string);
      if (!textCheck.valid) {
        return { ok: false, status: 400, error: textCheck.error };
      }
      inputBlocks.push({
        type: 'text',
        text: `Create a complete study kit from these class notes:\n\n${textCheck.value}`,
      });
    }
  } else if (hasPdf) {
    inputBlocks.push({
      type: 'text',
      text: 'Read this uploaded PDF document carefully and create a complete study kit from it. If the document is unreadable, blank, or contains no study content, explain clearly in the summary.',
    });
  } else {
    inputBlocks.push({
      type: 'text',
      text: 'Read the handwritten or printed notes in this photo and create a complete study kit from them. If the image is unreadable or contains no study content, explain clearly in the summary.',
    });
  }

  return {
    ok: true,
    studyMode,
    thinkingChoice,
    apiThinkingLevel,
    useWebSearch,
    wantsStream,
    inputBlocks,
  };
}

function finalizeStudyKit(params: {
  rawText: string;
  citationCandidates: CitationCandidate[];
  thinkingChoice: ThinkingChoice;
  apiThinkingLevel: ApiThinkingLevel;
  searchRequested: boolean;
  searchQueriesUsed: number;
  searchFallback: boolean;
  startedAt: number;
}): StudyKit {
  const {
    rawText,
    citationCandidates,
    thinkingChoice,
    apiThinkingLevel,
    searchRequested,
    searchQueriesUsed,
    searchFallback,
    startedAt,
  } = params;

  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Empty response received from Gemini.');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(extractJsonText(trimmed));
  } catch {
    throw new Error('Gemini returned malformed JSON. Please try generating again.');
  }

  const parsedKit = parseAndValidateStudyKit(parsedJson);
  const sources: GroundingSource[] =
    searchRequested && !searchFallback ? sanitizeGroundingSources(citationCandidates, 8) : [];

  const generationMeta: GenerationMeta = {
    model: MODEL_ID,
    thinkingChoice,
    apiThinkingLevel,
    searchRequested,
    searchQueriesUsed,
    searchFallback,
    ...(searchFallback ? { searchNotice: SEARCH_QUOTA_FALLBACK_NOTICE } : {}),
    durationMs: Math.max(100, Date.now() - startedAt),
  };

  return {
    ...parsedKit,
    thinkingChoice,
    webSearchUsed: searchRequested && !searchFallback && (searchQueriesUsed > 0 || sources.length > 0),
    ...(sources.length > 0 ? { sources } : {}),
    generationMeta,
  };
}

async function runSingleNonStreamAttempt(params: {
  ai: GoogleGenAI;
  inputBlocks: ModelInputBlock[];
  studyMode: StudyMode;
  apiThinkingLevel: ApiThinkingLevel;
  useSearchTool: boolean;
}): Promise<{ rawText: string; citations: CitationCandidate[]; searchQueriesUsed: number }> {
  const { ai, inputBlocks, studyMode, apiThinkingLevel, useSearchTool } = params;
  const interaction = await ai.interactions.create({
    model: MODEL_ID,
    input: inputBlocks,
    system_instruction: buildSystemInstruction(studyMode, useSearchTool),
    ...(useSearchTool ? { tools: [{ type: 'google_search' as const }] } : {}),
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

  const citations: CitationCandidate[] = [];
  let searchQueriesUsed = 0;
  const steps = (interaction as { steps?: Array<{ type?: string }> }).steps;
  if (Array.isArray(steps)) {
    collectCitationsFromSteps(steps, citations);
    for (const s of steps) {
      if (s?.type === 'google_search_call') {
        searchQueriesUsed += 1;
      }
    }
  }

  return {
    rawText: interaction.output_text ?? '',
    citations,
    searchQueriesUsed,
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

  const parsed = buildInputBlocks(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  const { studyMode, thinkingChoice, apiThinkingLevel, useWebSearch, wantsStream, inputBlocks } =
    parsed;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const startedAt = Date.now();

  if (!wantsStream) {
    let searchFallback = false;
    try {
      let attemptResult: {
        rawText: string;
        citations: CitationCandidate[];
        searchQueriesUsed: number;
      };
      try {
        attemptResult = await runSingleNonStreamAttempt({
          ai,
          inputBlocks,
          studyMode,
          apiThinkingLevel,
          useSearchTool: useWebSearch,
        });
      } catch (err) {
        if (useWebSearch && isQuotaOrRateLimitError(err)) {
          searchFallback = true;
          attemptResult = await runSingleNonStreamAttempt({
            ai,
            inputBlocks,
            studyMode,
            apiThinkingLevel,
            useSearchTool: false,
          });
        } else {
          throw err;
        }
      }

      const studyKit = finalizeStudyKit({
        rawText: attemptResult.rawText,
        citationCandidates: attemptResult.citations,
        thinkingChoice,
        apiThinkingLevel,
        searchRequested: useWebSearch,
        searchQueriesUsed: attemptResult.searchQueriesUsed,
        searchFallback,
        startedAt,
      });

      return NextResponse.json({ studyKit }, { status: 200 });
    } catch (err) {
      const details = extractErrorDetails(err);
      const message =
        err instanceof Error &&
        (err.message.includes('Generated ') || err.message.includes('malformed JSON'))
          ? err.message
          : details.message;
      return NextResponse.json({ error: message }, { status: details.status });
    }
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const send = (event: string, data: unknown) => {
        if (closed || req.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(formatSseEvent(event, data)));
        } catch {
          closed = true;
        }
      };

      const closeStream = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Stream already closed by client abort
        }
      };

      req.signal.addEventListener('abort', closeStream, { once: true });

      const emitProgress = (
        stage: GenerationStage,
        overrides?: Partial<Omit<GenerationProgressEvent, 'stage' | 'elapsedMs'>>
      ) => {
        const payload: GenerationProgressEvent = {
          stage,
          label: overrides?.label ?? STAGE_LABELS[stage],
          elapsedMs: Math.max(0, Date.now() - startedAt),
          ...(overrides?.detail ? { detail: overrides.detail } : {}),
          ...(typeof overrides?.searchQueriesUsed === 'number'
            ? { searchQueriesUsed: overrides.searchQueriesUsed }
            : {}),
          ...(overrides?.searchFallback !== undefined
            ? { searchFallback: overrides.searchFallback }
            : {}),
          ...(overrides?.searchNotice ? { searchNotice: overrides.searchNotice } : {}),
          ...(overrides?.counts ? { counts: overrides.counts } : {}),
        };
        send('progress', payload);
      };

      const consumeInteractionStream = async (
        useSearchTool: boolean,
        fallbackActive: boolean
      ): Promise<{
        rawText: string;
        citations: CitationCandidate[];
        searchQueriesUsed: number;
      }> => {
        const stepTypes = new Map<number, string>();
        const citations: CitationCandidate[] = [];
        let rawText = '';
        let searchQueriesUsed = 0;
        let thoughtEmitted = false;
        let lastStage: GenerationStage | null = null;
        let lastCountsKey = '';

        const thinkingDetail =
          thinkingChoice === 'high'
            ? 'Maximum depth (API: xhigh)'
            : thinkingChoice === 'low'
            ? 'Balanced speed (API: medium)'
            : 'Deep reasoning (API: high)';

        const sseStream = await ai.interactions.create({
          model: MODEL_ID,
          input: inputBlocks,
          system_instruction: buildSystemInstruction(studyMode, useSearchTool),
          ...(useSearchTool ? { tools: [{ type: 'google_search' as const }] } : {}),
          generation_config: {
            thinking_level: apiThinkingLevel,
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: STUDY_KIT_SCHEMA,
          },
          stream: true,
          store: false,
        });

        for await (const rawEvent of sseStream) {
          if (req.signal.aborted || closed) {
            throw new Error('REQUEST_ABORTED');
          }

          const ev = rawEvent as {
            event_type?: string;
            index?: number;
            step?: {
              type?: string;
              content?: Array<{
                type?: string;
                text?: string;
                annotations?: Array<{ type?: string; url?: string; title?: string }>;
              }>;
              result?: unknown;
            };
            delta?: {
              type?: string;
              text?: string;
              result?: unknown;
              annotation?: { type?: string; url?: string; title?: string };
              annotations?: Array<{ type?: string; url?: string; title?: string }>;
            };
            interaction?: {
              output_text?: string;
              steps?: unknown;
            };
            error?: { message?: string; code?: number; status?: number };
          };

          if (ev.event_type === 'error') {
            const errMsg = ev.error?.message || 'Gemini stream returned an error.';
            const streamErr = new Error(errMsg) as Error & { status?: number; code?: number };
            if (typeof ev.error?.code === 'number') streamErr.code = ev.error.code;
            if (typeof ev.error?.status === 'number') streamErr.status = ev.error.status;
            throw streamErr;
          }

          if (ev.event_type === 'step.start') {
            const stepType = ev.step?.type;
            if (typeof ev.index === 'number' && typeof stepType === 'string') {
              stepTypes.set(ev.index, stepType);
            }

            if (stepType === 'google_search_call') {
              searchQueriesUsed += 1;
              lastStage = 'searching';
              emitProgress('searching', {
                detail: 'Max 1 Google Search query per study kit',
                searchQueriesUsed,
                searchFallback: fallbackActive,
              });
            } else if (stepType === 'thought' && !thoughtEmitted) {
              thoughtEmitted = true;
              lastStage = 'thinking';
              emitProgress('thinking', {
                detail: fallbackActive ? `${thinkingDetail} · notes only` : thinkingDetail,
                searchQueriesUsed,
                searchFallback: fallbackActive,
                ...(fallbackActive ? { searchNotice: SEARCH_QUOTA_FALLBACK_NOTICE } : {}),
              });
            } else if (stepType === 'google_search_result' && Array.isArray(ev.step?.result)) {
              collectCitationsFromSteps([ev.step], citations);
            }
          } else if (ev.event_type === 'step.delta' && ev.delta) {
            const stepType = typeof ev.index === 'number' ? stepTypes.get(ev.index) : undefined;
            const deltaType = ev.delta.type;

            if (deltaType === 'thought_signature' && !thoughtEmitted) {
              thoughtEmitted = true;
              lastStage = 'thinking';
              emitProgress('thinking', {
                detail: fallbackActive ? `${thinkingDetail} · notes only` : thinkingDetail,
                searchQueriesUsed,
                searchFallback: fallbackActive,
                ...(fallbackActive ? { searchNotice: SEARCH_QUOTA_FALLBACK_NOTICE } : {}),
              });
            } else if (deltaType === 'google_search_result' && Array.isArray(ev.delta.result)) {
              collectCitationsFromSteps(
                [{ type: 'google_search_result', result: ev.delta.result }],
                citations
              );
            } else if (deltaType === 'text' && typeof ev.delta.text === 'string' && stepType !== 'thought') {
              rawText += ev.delta.text;
              const detected = detectJsonProgress(rawText);
              const countsKey = `${detected.counts.summary}-${detected.counts.keyTerms}-${detected.counts.flashcards}-${detected.counts.quiz}-${detected.counts.studyPlan}`;
              if (detected.stage !== lastStage || countsKey !== lastCountsKey) {
                lastStage = detected.stage;
                lastCountsKey = countsKey;
                emitProgress(detected.stage, {
                  counts: detected.counts as GenerationCounts,
                  searchQueriesUsed,
                  searchFallback: fallbackActive,
                  ...(fallbackActive ? { searchNotice: SEARCH_QUOTA_FALLBACK_NOTICE } : {}),
                });
              }
            }

            if (ev.delta.annotation?.type === 'url_citation' && ev.delta.annotation.url) {
              citations.push({
                url: ev.delta.annotation.url,
                title: ev.delta.annotation.title,
              });
            }
            if (Array.isArray(ev.delta.annotations)) {
              for (const ann of ev.delta.annotations) {
                if (ann?.type === 'url_citation' && ann.url) {
                  citations.push({ url: ann.url, title: ann.title });
                }
              }
            }
          } else if (ev.event_type === 'step.stop' && ev.step) {
            collectCitationsFromSteps([ev.step], citations);
          } else if (ev.event_type === 'interaction.completed' && ev.interaction) {
            collectCitationsFromSteps(ev.interaction.steps, citations);
            if (!rawText && typeof ev.interaction.output_text === 'string') {
              rawText = ev.interaction.output_text;
            }
          }
        }

        return { rawText, citations, searchQueriesUsed };
      };

      try {
        emitProgress('preparing', {
          label: useWebSearch
            ? 'Checking notes & live search (max 1)'
            : 'Reading and validating your notes',
          detail: useWebSearch
            ? 'Auto-continues from your notes if search quota is hit.'
            : 'Building directly from your notes with Gemini 4 Helium.',
          searchQueriesUsed: 0,
          searchFallback: false,
        });

        let searchFallback = false;
        let result: {
          rawText: string;
          citations: CitationCandidate[];
          searchQueriesUsed: number;
        };

        try {
          result = await consumeInteractionStream(useWebSearch, false);
        } catch (err) {
          if (err instanceof Error && err.message === 'REQUEST_ABORTED') {
            closeStream();
            return;
          }
          if (useWebSearch && isQuotaOrRateLimitError(err)) {
            searchFallback = true;
            emitProgress('thinking', {
              label: 'Continuing from your notes',
              detail: 'Generating with Gemini 4 Helium without web search',
              searchQueriesUsed: 0,
              searchFallback: true,
              searchNotice: SEARCH_QUOTA_FALLBACK_NOTICE,
            });
            result = await consumeInteractionStream(false, true);
          } else {
            throw err;
          }
        }

        const finalCounts = detectJsonProgress(result.rawText).counts;
        emitProgress('validating', {
          counts: finalCounts,
          searchQueriesUsed: result.searchQueriesUsed,
          searchFallback,
          ...(searchFallback ? { searchNotice: SEARCH_QUOTA_FALLBACK_NOTICE } : {}),
        });

        const studyKit = finalizeStudyKit({
          rawText: result.rawText,
          citationCandidates: result.citations,
          thinkingChoice,
          apiThinkingLevel,
          searchRequested: useWebSearch,
          searchQueriesUsed: result.searchQueriesUsed,
          searchFallback,
          startedAt,
        });

        send('complete', { studyKit });
      } catch (err) {
        if (err instanceof Error && err.message === 'REQUEST_ABORTED') {
          closeStream();
          return;
        }
        const details = extractErrorDetails(err);
        const message =
          err instanceof Error &&
          (err.message.includes('Generated ') || err.message.includes('malformed JSON'))
            ? err.message
            : details.message;
        send('error', { error: message, status: details.status });
      } finally {
        req.signal.removeEventListener('abort', closeStream);
        closeStream();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
