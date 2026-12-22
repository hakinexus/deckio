import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  MAX_COMBINED_UPLOAD_BYTES,
  MAX_IMAGES_COUNT,
  MAX_NOTES_LENGTH,
  calculateCombinedUploadBytes,
  detectJsonProgress,
  extractJsonText,
  formatSseEvent,
  mapThinkingChoiceToApiLevel,
  normalizeFlashcardCount,
  normalizeQuizCount,
  normalizeStudyMode,
  normalizeThinkingChoice,
  parseAndValidateQuizOnly,
  parseAndValidateStudyKit,
  resolveGeminiApiKeys,
  sanitizeGroundingSources,
  validateTextNotes,
  validateUploadedImage,
  validateUploadedPdf,
} from '@/lib/study-utils';
import type {
  ApiThinkingLevel,
  ExistingKitContext,
  FlashcardCount,
  GenerationCounts,
  GenerationMeta,
  GenerationProgressEvent,
  GenerationStage,
  GroundingSource,
  QuizCount,
  StudyKit,
  StudyMode,
  ThinkingChoice,
} from '@/lib/study-types';

export const runtime = 'nodejs';
export const maxDuration = 180;

const MODEL_ID = 'gemini-helium' as const;
const SEARCH_QUOTA_FALLBACK_NOTICE =
  'Google Search reached the quota limit for this API key, so this kit was built directly from your notes with Gemini 4 Helium.';

function buildQuizSchemaProperty(quizCount: QuizCount) {
  return {
    type: 'array',
    minItems: quizCount,
    maxItems: quizCount,
    description: `Exactly ${quizCount} distinct multiple-choice questions.`,
    items: {
      type: 'object',
      properties: {
        question: { type: 'string' },
        optionA: { type: 'string', description: 'First answer choice (index 0).' },
        optionB: { type: 'string', description: 'Second answer choice (index 1).' },
        optionC: { type: 'string', description: 'Third answer choice (index 2).' },
        optionD: { type: 'string', description: 'Fourth answer choice (index 3).' },
        correctIndex: {
          type: 'integer',
          minimum: 0,
          maximum: 3,
          description: 'Zero-based index (0=A, 1=B, 2=C, 3=D) of the single correct option.',
        },
        explanation: {
          type: 'string',
          description: 'Clear 1 to 2 sentence explanation of why the correct option is right.',
        },
      },
      required: ['question', 'optionA', 'optionB', 'optionC', 'optionD', 'correctIndex', 'explanation'],
    },
  };
}

function buildStudyKitSchema(flashcardCount: FlashcardCount, quizCount: QuizCount) {
  return {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: 'Short, descriptive topic title inferred from the notes (4 to 8 words).',
      },
      subject: {
        type: 'string',
        description: 'Academic subject area (e.g., Biology, Algebra, Physics, Chemistry, History).',
      },
      summary: {
        type: 'array',
        description: '3 to 5 concise, high-signal bullet-point takeaways capturing the essential ideas.',
        items: { type: 'string' },
      },
      keyTerms: {
        type: 'array',
        description: '4 to 8 important vocabulary terms or concepts with crisp 1-sentence definitions.',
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
        minItems: flashcardCount,
        maxItems: flashcardCount,
        description: `Exactly ${flashcardCount} active-recall flashcards covering distinct testable facts and relationships.`,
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
      quiz: buildQuizSchemaProperty(quizCount),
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
}

function buildQuizOnlySchema(quizCount: QuizCount) {
  return {
    type: 'object',
    properties: {
      quiz: buildQuizSchemaProperty(quizCount),
    },
    required: ['quiz'],
  };
}

function buildSystemInstruction(params: {
  mode: StudyMode;
  useWebSearch: boolean;
  flashcardCount: FlashcardCount;
  quizCount: QuizCount;
  mathMode: boolean;
  action: 'full' | 'quiz_only';
}): string {
  const { mode, useWebSearch, flashcardCount, quizCount, mathMode, action } = params;

  const base =
    action === 'quiz_only'
      ? [
          'You are StudySnap AI, a sharp and supportive high school tutor.',
          `Generate a FRESH set of exactly ${quizCount} multiple-choice quiz questions grounded strictly in the provided study materials.`,
          'Rules:',
          '- Every question must have exactly 4 plausible, distinct options and a verified zero-based correctIndex (0-3). Vary correctIndex evenly across questions.',
          '- Cover diverse concepts across the material rather than repeating trivial variations.',
          '- Include clear 1 to 2 sentence explanations for every question.',
          '- Do not spawn sub-agents or perform multi-step tool loops.',
          '- Output valid JSON matching the requested schema only.',
        ]
      : [
          'You are StudySnap AI, a sharp and supportive high school tutor.',
          'Convert all provided materials (class notes, uploaded PDF document, .txt file, and/or photos of textbook/whiteboard/notebook pages) into one unified, exam-ready study kit.',
          'Rules:',
          '- Ground every single fact, term, flashcard, quiz question, and study step strictly in the provided materials.',
          '- When multiple sources are attached (for example, a PDF plus photos and/or extra student notes), synthesize them together and highlight the combined concepts.',
          '- If an image or PDF contains handwritten/printed notes, slides, diagrams, or dense textbook pages, carefully read and interpret all relevant content before generating.',
          '- Produce between 3 and 5 concise summary takeaways (no filler).',
          `- Produce exactly ${flashcardCount} distinct active-recall flashcards with crisp hints (no duplicates).`,
          `- Produce exactly ${quizCount} distinct multiple-choice quiz questions with exactly 4 plausible, distinct options each and a verified zero-based correctIndex (0-3). Vary correctIndex evenly across questions.`,
          '- Produce a realistic 3-step bite-sized study plan tailored specifically to the trickiest concepts in the materials.',
          '- Keep language clear, encouraging, and appropriate for high school students.',
          '- Do not spawn sub-agents or perform multi-step tool loops.',
          '- Output valid JSON matching the requested schema only.',
        ];

  const modeGuidance =
    mode === 'exam'
      ? 'Mode: Exam Prep. Focus sharply on high-yield exam traps, distinctions, formulas, cause-and-effect chains, and challenging distractor options in the quiz.'
      : mode === 'simple'
      ? 'Mode: Simple (Explain Like I’m New). Use plain, crystal-clear everyday analogies, short sentences, zero unnecessary jargon, and gentle confidence-building hints.'
      : 'Mode: Balanced. Blend clear conceptual explanations with testable facts and practical active recall.';

  const mathGuidance = mathMode
    ? [
        'Math & Formula Mode (KaTeX LaTeX ON):',
        '- Format ALL mathematical equations, algebraic expressions, physics formulas, units with exponents, vectors, Greek symbols, derivatives, integrals, and chemical equations/formulas using clean KaTeX-compatible LaTeX.',
        '- Use inline math wrapped in single dollar signs like $E = mc^2$, $H_2SO_4$, or $\\frac{dv}{dt}$.',
        '- Use display math wrapped in double dollar signs $$...$$ only for key standalone equations.',
        '- Do NOT wrap ordinary words or plain currency values (like $5 or $10) in dollar signs.',
        '- CRITICAL JSON formatting: Use standard JSON double quotes only (never single quotes around strings), escape every LaTeX backslash inside JSON strings (e.g., "\\\\frac"), and never output placeholder strings.',
      ].join('\n')
    : 'Formatting: Write plain, clean readable text without unnecessary raw LaTeX delimiters.';

  const groundingGuidance = useWebSearch
    ? [
        'Live Grounding Cap: Google Search is enabled with a STRICT LIMIT of AT MOST ONE (1) single search query total.',
        '- Anchor the study kit in the student’s attached materials first.',
        '- Only invoke google_search if verifying or updating live/time-sensitive facts genuinely helps.',
        '- Never execute more than 1 Google Search call, never chain follow-up searches, and never invoke sub-agents or extra tools.',
      ].join('\n')
    : 'Grounding: Strictly rely on the provided materials without external web searches.';

  return [...base, modeGuidance, mathGuidance, groundingGuidance].join('\n');
}

function buildStageLabels(flashcardCount: FlashcardCount, quizCount: QuizCount): Record<GenerationStage, string> {
  return {
    preparing: 'Reading and validating your materials',
    searching: 'Running 1 live web search',
    thinking: 'Reasoning with Gemini 4 Helium',
    writing_summary: 'Writing key summary takeaways',
    writing_terms: 'Building key terms glossary',
    writing_flashcards: `Writing ${flashcardCount} active-recall flashcards`,
    writing_quiz: `Drafting ${quizCount} quiz questions`,
    writing_plan: 'Structuring 3-step study plan',
    validating: 'Checking accuracy and formatting',
  };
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

function isKeyFailoverEligibleError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof Error) {
    if (err.message === 'REQUEST_ABORTED') return false;
    if (
      err.message.includes('Generated ') ||
      err.message.includes('malformed JSON') ||
      err.message.includes('Empty response')
    ) {
      return false;
    }
  }
  if (isQuotaOrRateLimitError(err)) return true;

  const errObj = err as { status?: number; code?: number; message?: string };
  const statusCode =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
      ? errObj.code
      : 0;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message.toLowerCase() : '';

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    rawMessage.includes('api_key_invalid') ||
    rawMessage.includes('permission_denied') ||
    (statusCode === 400 && rawMessage.includes('api key'))
  ) {
    return true;
  }

  if (
    statusCode === 500 ||
    statusCode === 502 ||
    statusCode === 503 ||
    statusCode === 504 ||
    rawMessage.includes('unavailable') ||
    rawMessage.includes('internal') ||
    rawMessage.includes('fetch failed') ||
    rawMessage.includes('network') ||
    rawMessage.includes('econn') ||
    rawMessage.includes('etimedout')
  ) {
    return true;
  }

  return false;
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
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
      message: 'The configured Gemini API key appears invalid. Please check your GEMINI_API_KEY variables.',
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
        'Rate limit or quota reached for all configured Gemini API keys. Please wait a moment and try again, or try Low thinking.',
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
    message: 'Could not generate your request right now. Please try again in a moment.',
  };
}

type ModelInputBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: 'image/png' | 'image/jpeg' | 'image/webp'; data: string }
  | { type: 'document'; mime_type: 'application/pdf'; data: string };

function formatExistingContext(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const ctx = raw as Partial<ExistingKitContext>;
  const lines: string[] = [];
  if (typeof ctx.title === 'string' && ctx.title.trim()) {
    lines.push(`Topic: ${ctx.title.trim().slice(0, 200)}`);
  }
  if (typeof ctx.subject === 'string' && ctx.subject.trim()) {
    lines.push(`Subject: ${ctx.subject.trim().slice(0, 120)}`);
  }
  if (Array.isArray(ctx.summary) && ctx.summary.length > 0) {
    lines.push('Key Takeaways:');
    for (const s of ctx.summary.slice(0, 8)) {
      if (typeof s === 'string' && s.trim()) {
        lines.push(`- ${s.trim().slice(0, 600)}`);
      }
    }
  }
  if (Array.isArray(ctx.keyTerms) && ctx.keyTerms.length > 0) {
    lines.push('Key Terms:');
    for (const kt of ctx.keyTerms.slice(0, 12)) {
      if (kt && typeof kt.term === 'string' && typeof kt.definition === 'string') {
        lines.push(`- ${kt.term.trim().slice(0, 100)}: ${kt.definition.trim().slice(0, 400)}`);
      }
    }
  }
  return lines.length > 0 ? lines.join('\n') : null;
}

function buildInputBlocks(body: unknown):
  | {
      ok: true;
      action: 'full' | 'quiz_only';
      studyMode: StudyMode;
      thinkingChoice: ThinkingChoice;
      apiThinkingLevel: ApiThinkingLevel;
      useWebSearch: boolean;
      flashcardCount: FlashcardCount;
      quizCount: QuizCount;
      mathMode: boolean;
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
    images,
    pdf,
    studyMode: rawStudyMode,
    thinkingChoice: rawThinkingChoice,
    useWebSearch: rawUseWebSearch,
    flashcardCount: rawFlashcardCount,
    quizCount: rawQuizCount,
    mathMode: rawMathMode,
    action: rawAction,
    existingKitContext,
    stream: rawStream,
  } = body as {
    notes?: unknown;
    image?: unknown;
    images?: unknown;
    pdf?: unknown;
    studyMode?: unknown;
    thinkingChoice?: unknown;
    useWebSearch?: unknown;
    flashcardCount?: unknown;
    quizCount?: unknown;
    mathMode?: unknown;
    action?: unknown;
    existingKitContext?: unknown;
    stream?: unknown;
  };

  const action: 'full' | 'quiz_only' = rawAction === 'quiz_only' ? 'quiz_only' : 'full';
  const studyMode = normalizeStudyMode(rawStudyMode);
  const thinkingChoice = normalizeThinkingChoice(rawThinkingChoice);
  const apiThinkingLevel = mapThinkingChoiceToApiLevel(thinkingChoice);
  const useWebSearch = action === 'full' && typeof rawUseWebSearch === 'boolean' ? rawUseWebSearch : false;
  const flashcardCount = normalizeFlashcardCount(rawFlashcardCount);
  const quizCount = normalizeQuizCount(rawQuizCount);
  const mathMode = typeof rawMathMode === 'boolean' ? rawMathMode : false;
  const wantsStream = rawStream === true && action === 'full';
  const hasNotes = typeof notes === 'string' && notes.trim().length > 0;

  // Normalize images from either images[] array or legacy single image field
  const rawImageList: unknown[] = Array.isArray(images)
    ? images
    : image !== undefined && image !== null
    ? [image]
    : [];

  if (rawImageList.length > MAX_IMAGES_COUNT) {
    return {
      ok: false,
      status: 400,
      error: `You can attach up to ${MAX_IMAGES_COUNT} photos at a time.`,
    };
  }

  const validatedImages: Array<{
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    base64: string;
    sizeBytes: number;
  }> = [];

  for (const item of rawImageList) {
    const check = validateUploadedImage(item);
    if (!check.valid) {
      return { ok: false, status: 400, error: check.error };
    }
    validatedImages.push({
      mimeType: check.value.mimeType,
      base64: check.value.base64,
      sizeBytes: check.value.sizeBytes ?? 0,
    });
  }

  let validatedPdf: { base64: string; sizeBytes: number } | null = null;
  if (pdf !== undefined && pdf !== null) {
    const pdfCheck = validateUploadedPdf(pdf);
    if (!pdfCheck.valid) {
      return { ok: false, status: 400, error: pdfCheck.error };
    }
    validatedPdf = {
      base64: pdfCheck.value.base64,
      sizeBytes: pdfCheck.value.sizeBytes ?? 0,
    };
  }

  const combinedBytes = calculateCombinedUploadBytes(validatedPdf, validatedImages);
  if (combinedBytes > MAX_COMBINED_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 400,
      error: 'Combined attached files must be 16 MB or smaller. Remove a file or use a smaller PDF/photo.',
    };
  }

  const contextFallback = action === 'quiz_only' ? formatExistingContext(existingKitContext) : null;
  const hasFiles = Boolean(validatedPdf) || validatedImages.length > 0;

  if (!hasNotes && !hasFiles && !contextFallback) {
    return {
      ok: false,
      status: 400,
      error: 'Please paste class notes or attach a PDF, .txt file, or photo before generating.',
    };
  }

  const inputBlocks: ModelInputBlock[] = [];

  if (validatedPdf) {
    inputBlocks.push({
      type: 'document',
      mime_type: 'application/pdf',
      data: validatedPdf.base64,
    });
  }

  for (const img of validatedImages) {
    inputBlocks.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.base64,
    });
  }

  if (action === 'quiz_only') {
    if (hasNotes) {
      const textVal = (notes as string).trim();
      if (textVal.length > MAX_NOTES_LENGTH) {
        return {
          ok: false,
          status: 400,
          error: `Notes must be under ${MAX_NOTES_LENGTH.toLocaleString()} characters.`,
        };
      }
      inputBlocks.push({
        type: 'text',
        text: `Generate a fresh set of ${quizCount} distinct multiple-choice quiz questions based on all attached materials and these notes:\n\n${textVal}`,
      });
    } else if (hasFiles) {
      inputBlocks.push({
        type: 'text',
        text: `Generate a fresh set of ${quizCount} distinct multiple-choice quiz questions covering all attached PDF/image materials.`,
      });
    } else if (contextFallback) {
      inputBlocks.push({
        type: 'text',
        text: `Generate a fresh set of ${quizCount} distinct multiple-choice quiz questions from this study kit context:\n\n${contextFallback}`,
      });
    }
  } else if (hasNotes) {
    if (hasFiles) {
      const caption = (notes as string).trim();
      if (caption.length > MAX_NOTES_LENGTH) {
        return {
          ok: false,
          status: 400,
          error: `Extra notes must be under ${MAX_NOTES_LENGTH.toLocaleString()} characters.`,
        };
      }
      const sourceSummary = [
        validatedPdf ? 'the attached PDF document' : '',
        validatedImages.length > 0
          ? `${validatedImages.length} attached ${validatedImages.length === 1 ? 'photo' : 'photos'}`
          : '',
      ]
        .filter(Boolean)
        .join(' and ');
      inputBlocks.push({
        type: 'text',
        text: `Combine ${sourceSummary} together with these additional student notes into one unified study kit with ${flashcardCount} flashcards and ${quizCount} quiz questions:\n\n${caption}`,
      });
    } else {
      const textCheck = validateTextNotes(notes as string);
      if (!textCheck.valid) {
        return { ok: false, status: 400, error: textCheck.error };
      }
      inputBlocks.push({
        type: 'text',
        text: `Create a complete study kit with ${flashcardCount} flashcards and ${quizCount} quiz questions from these class notes:\n\n${textCheck.value}`,
      });
    }
  } else {
    inputBlocks.push({
      type: 'text',
      text: `Read all attached materials carefully and combine them into one complete study kit with ${flashcardCount} flashcards and ${quizCount} quiz questions. If a file is unreadable or contains no study content, explain clearly in the summary.`,
    });
  }

  return {
    ok: true,
    action,
    studyMode,
    thinkingChoice,
    apiThinkingLevel,
    useWebSearch,
    flashcardCount,
    quizCount,
    mathMode,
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
  flashcardCount: FlashcardCount;
  quizCount: QuizCount;
  mathMode: boolean;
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
    flashcardCount,
    quizCount,
    mathMode,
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

  const parsedKit = parseAndValidateStudyKit(parsedJson, {
    expectedFlashcards: flashcardCount,
    expectedQuiz: quizCount,
  });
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
    mathMode,
    requestedFlashcardCount: flashcardCount,
    requestedQuizCount: quizCount,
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
  flashcardCount: FlashcardCount;
  quizCount: QuizCount;
  mathMode: boolean;
  action: 'full' | 'quiz_only';
}): Promise<{ rawText: string; citations: CitationCandidate[]; searchQueriesUsed: number }> {
  const {
    ai,
    inputBlocks,
    studyMode,
    apiThinkingLevel,
    useSearchTool,
    flashcardCount,
    quizCount,
    mathMode,
    action,
  } = params;
  const interaction = await ai.interactions.create({
    model: MODEL_ID,
    input: inputBlocks,
    system_instruction: buildSystemInstruction({
      mode: studyMode,
      useWebSearch: useSearchTool,
      flashcardCount,
      quizCount,
      mathMode,
      action,
    }),
    ...(useSearchTool ? { tools: [{ type: 'google_search' as const }] } : {}),
    generation_config: {
      thinking_level: apiThinkingLevel,
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema:
        action === 'quiz_only'
          ? buildQuizOnlySchema(quizCount)
          : buildStudyKitSchema(flashcardCount, quizCount),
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

async function runNonStreamWithKeyFailover(params: {
  apiKeys: string[];
  inputBlocks: ModelInputBlock[];
  studyMode: StudyMode;
  apiThinkingLevel: ApiThinkingLevel;
  useSearchTool: boolean;
  flashcardCount: FlashcardCount;
  quizCount: QuizCount;
  mathMode: boolean;
  action: 'full' | 'quiz_only';
}): Promise<{ rawText: string; citations: CitationCandidate[]; searchQueriesUsed: number }> {
  const { apiKeys, ...rest } = params;
  let lastError: unknown;
  for (let i = 0; i < apiKeys.length; i += 1) {
    try {
      return await runSingleNonStreamAttempt({
        ai: createGeminiClient(apiKeys[i]),
        ...rest,
      });
    } catch (err) {
      lastError = err;
      if (!isKeyFailoverEligibleError(err) || i === apiKeys.length - 1) {
        throw err;
      }
    }
  }
  throw lastError;
}

export async function POST(req: NextRequest) {
  const apiKeys = resolveGeminiApiKeys(process.env);
  if (apiKeys.length === 0) {
    return NextResponse.json(
      {
        error:
          'No Gemini API key is configured on the server. Add GEMINI_API_KEY (or GEMINI_API_KEY1, GEMINI_API_KEY2, ...) in .env.local or Vercel Environment Variables, then restart/redeploy.',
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

  const {
    action,
    studyMode,
    thinkingChoice,
    apiThinkingLevel,
    useWebSearch,
    flashcardCount,
    quizCount,
    mathMode,
    wantsStream,
    inputBlocks,
  } = parsed;

  const startedAt = Date.now();
  const stageLabels = buildStageLabels(flashcardCount, quizCount);

  if (action === 'quiz_only') {
    try {
      const attempt = await runNonStreamWithKeyFailover({
        apiKeys,
        inputBlocks,
        studyMode,
        apiThinkingLevel,
        useSearchTool: false,
        flashcardCount,
        quizCount,
        mathMode,
        action: 'quiz_only',
      });

      const trimmed = attempt.rawText.trim();
      if (!trimmed) {
        throw new Error('Empty response received from Gemini.');
      }
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(extractJsonText(trimmed));
      } catch {
        throw new Error('Gemini returned malformed JSON. Please try regenerating the quiz.');
      }

      const quiz = parseAndValidateQuizOnly(parsedJson, quizCount);
      return NextResponse.json(
        { quiz, requestedQuizCount: quizCount, durationMs: Math.max(100, Date.now() - startedAt) },
        { status: 200 }
      );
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

  if (!wantsStream) {
    let searchFallback = false;
    try {
      let attemptResult: {
        rawText: string;
        citations: CitationCandidate[];
        searchQueriesUsed: number;
      };
      try {
        attemptResult = await runNonStreamWithKeyFailover({
          apiKeys,
          inputBlocks,
          studyMode,
          apiThinkingLevel,
          useSearchTool: useWebSearch,
          flashcardCount,
          quizCount,
          mathMode,
          action: 'full',
        });
      } catch (err) {
        if (useWebSearch && isQuotaOrRateLimitError(err)) {
          searchFallback = true;
          attemptResult = await runNonStreamWithKeyFailover({
            apiKeys,
            inputBlocks,
            studyMode,
            apiThinkingLevel,
            useSearchTool: false,
            flashcardCount,
            quizCount,
            mathMode,
            action: 'full',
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
        flashcardCount,
        quizCount,
        mathMode,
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
          label: overrides?.label ?? stageLabels[stage],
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
        aiClient: GoogleGenAI,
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

        const sseStream = await aiClient.interactions.create({
          model: MODEL_ID,
          input: inputBlocks,
          system_instruction: buildSystemInstruction({
            mode: studyMode,
            useWebSearch: useSearchTool,
            flashcardCount,
            quizCount,
            mathMode,
            action: 'full',
          }),
          ...(useSearchTool ? { tools: [{ type: 'google_search' as const }] } : {}),
          generation_config: {
            thinking_level: apiThinkingLevel,
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: buildStudyKitSchema(flashcardCount, quizCount),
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
              const detected = detectJsonProgress(rawText, { flashcardCount, quizCount });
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

      const runStreamWithKeyFailover = async (
        useSearchTool: boolean,
        fallbackActive: boolean
      ): Promise<{
        rawText: string;
        citations: CitationCandidate[];
        searchQueriesUsed: number;
      }> => {
        let lastError: unknown;
        for (let i = 0; i < apiKeys.length; i += 1) {
          if (i > 0) {
            emitProgress(fallbackActive ? 'thinking' : 'preparing', {
              label: fallbackActive
                ? 'Continuing from your notes'
                : 'Switching to backup Gemini key',
              detail: `Attempting key ${i + 1} of ${apiKeys.length}`,
              searchQueriesUsed: 0,
              searchFallback: fallbackActive,
              ...(fallbackActive ? { searchNotice: SEARCH_QUOTA_FALLBACK_NOTICE } : {}),
            });
          }
          try {
            return await consumeInteractionStream(
              createGeminiClient(apiKeys[i]),
              useSearchTool,
              fallbackActive
            );
          } catch (err) {
            lastError = err;
            if (!isKeyFailoverEligibleError(err) || i === apiKeys.length - 1) {
              throw err;
            }
          }
        }
        throw lastError;
      };

      try {
        emitProgress('preparing', {
          label: useWebSearch
            ? 'Checking notes & live search (max 1)'
            : 'Reading and validating your materials',
          detail: useWebSearch
            ? 'Auto-continues from your notes if search quota is hit.'
            : mathMode
            ? 'Math/Formula Mode enabled (LaTeX/KaTeX).'
            : 'Building directly from your materials with Gemini 4 Helium.',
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
          result = await runStreamWithKeyFailover(useWebSearch, false);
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
            result = await runStreamWithKeyFailover(false, true);
          } else {
            throw err;
          }
        }

        const finalCounts = detectJsonProgress(result.rawText, { flashcardCount, quizCount }).counts;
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
          flashcardCount,
          quizCount,
          mathMode,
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
