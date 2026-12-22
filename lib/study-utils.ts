import type {
  ApiThinkingLevel,
  Flashcard,
  FlashcardCount,
  GenerationCounts,
  GenerationStage,
  GroundingSource,
  QuizCount,
  QuizQuestion,
  SavedStudySession,
  StudyKit,
  StudyMode,
  StudyPlanStep,
  ThinkingChoice,
  UploadedImagePayload,
  UploadedPdfPayload,
} from './study-types';

export const FLASHCARD_COUNTS: readonly FlashcardCount[] = [5, 10, 15, 20, 30];
export const QUIZ_COUNTS: readonly QuizCount[] = [5, 10, 15, 20];
export const MAX_NOTES_LENGTH = 20000;
export const MIN_NOTES_LENGTH = 20;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB decoded limit per image
export const MAX_IMAGES_COUNT = 3; // Up to 3 photos combined
export const MAX_PDF_BYTES = Math.floor(4.3 * 1024 * 1024); // 4.3 MB decoded limit (fits Vercel 4.5 MB limit)
export const MAX_COMBINED_UPLOAD_BYTES = 16 * 1024 * 1024; // 16 MB combined across PDF + photos
export const MAX_TXT_BYTES = 2 * 1024 * 1024; // 2 MB raw file size cap
export const MAX_SAVED_SESSIONS = 8;
export const ALLOWED_IMAGE_MIME_TYPES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
]);
export const ALLOWED_PDF_MIME_TYPES = new Set<string>(['application/pdf']);
export const ALLOWED_TEXT_MIME_TYPES = new Set<string>(['text/plain']);

export function normalizeStudyMode(value: unknown): StudyMode {
  if (value === 'exam' || value === 'simple' || value === 'balanced') {
    return value;
  }
  return 'balanced';
}

export function normalizeThinkingChoice(value: unknown): ThinkingChoice {
  if (value === 'low' || value === 'medium' || value === 'high') {
    return value;
  }
  return 'medium';
}

export function normalizeFlashcardCount(value: unknown): FlashcardCount {
  if (value === 5 || value === 10 || value === 15 || value === 20 || value === 30) {
    return value;
  }
  return 5;
}

export function normalizeQuizCount(value: unknown): QuizCount {
  if (value === 5 || value === 10 || value === 15 || value === 20) {
    return value;
  }
  return 5;
}

export function calculateCombinedUploadBytes(
  pdf: { sizeBytes?: number; base64?: string } | null | undefined,
  images: Array<{ sizeBytes?: number; base64?: string }>
): number {
  const pdfBytes = pdf
    ? typeof pdf.sizeBytes === 'number'
      ? pdf.sizeBytes
      : pdf.base64
      ? estimateBase64Bytes(pdf.base64)
      : 0
    : 0;
  const imgBytes = images.reduce((sum, img) => {
    if (typeof img.sizeBytes === 'number') return sum + img.sizeBytes;
    return sum + (img.base64 ? estimateBase64Bytes(img.base64) : 0);
  }, 0);
  return pdfBytes + imgBytes;
}

export interface MathSegment {
  type: 'text' | 'inline' | 'display';
  value: string;
}

/**
 * Safely splits prose and LaTeX math expressions ($$...$$, \[...\], $...$, \(...\))
 * without treating ordinary currency values like "$5 or $10" as math.
 */
export function splitMathSegments(input: string): MathSegment[] {
  if (!input) return [];
  const segments: MathSegment[] = [];
  let i = 0;
  let textStart = 0;

  const pushText = (end: number) => {
    if (end > textStart) {
      segments.push({ type: 'text', value: input.slice(textStart, end) });
    }
  };

  while (i < input.length) {
    // Display $$...$$
    if (input[i] === '$' && input[i + 1] === '$') {
      const close = input.indexOf('$$', i + 2);
      if (close !== -1) {
        const expr = input.slice(i + 2, close).trim();
        if (expr.length > 0) {
          pushText(i);
          segments.push({ type: 'display', value: expr });
          i = close + 2;
          textStart = i;
          continue;
        }
      }
      i += 2;
      continue;
    }

    // Display \[...\]
    if (input[i] === '\\' && input[i + 1] === '[') {
      const close = input.indexOf('\\]', i + 2);
      if (close !== -1) {
        const expr = input.slice(i + 2, close).trim();
        if (expr.length > 0) {
          pushText(i);
          segments.push({ type: 'display', value: expr });
          i = close + 2;
          textStart = i;
          continue;
        }
      }
      i += 2;
      continue;
    }

    // Inline \(...\)
    if (input[i] === '\\' && input[i + 1] === '(') {
      const close = input.indexOf('\\)', i + 2);
      if (close !== -1) {
        const expr = input.slice(i + 2, close).trim();
        if (expr.length > 0) {
          pushText(i);
          segments.push({ type: 'inline', value: expr });
          i = close + 2;
          textStart = i;
          continue;
        }
      }
      i += 2;
      continue;
    }

    // Inline $...$ (skip escaped \$, whitespace right after opening $, and pure currency digits)
    if (input[i] === '$' && input[i - 1] !== '\\') {
      const next = input[i + 1];
      if (!next || /\s/.test(next) || next === '$') {
        i += 1;
        continue;
      }
      let close = i + 1;
      while (close < input.length) {
        if (input[close] === '$' && input[close - 1] !== '\\') break;
        if (input[close] === '\n') {
          close = -1;
          break;
        }
        close += 1;
      }
      if (close !== -1 && close < input.length) {
        const rawInner = input.slice(i + 1, close);
        const endsWithSpace = /\s$/.test(rawInner);
        const prevChar = i > 0 ? input[i - 1] : '';
        const nextAfterClose = input[close + 1] ?? '';
        const looksLikeCurrency =
          /^\d+(?:,\d{3})*(?:\.\d+)?$/.test(rawInner.trim()) &&
          !/[a-zA-Z\\^_=+\-*/]/.test(rawInner);
        const hasDigitAfter = /\d/.test(nextAfterClose);
        const hasWordBefore = /[0-9]/.test(prevChar);
        if (!endsWithSpace && !looksLikeCurrency && !hasDigitAfter && !hasWordBefore && rawInner.trim().length > 0) {
          pushText(i);
          segments.push({ type: 'inline', value: rawInner.trim() });
          i = close + 1;
          textStart = i;
          continue;
        }
      }
      i += 1;
      continue;
    }

    i += 1;
  }

  pushText(input.length);
  return segments;
}

export function mapThinkingChoiceToApiLevel(choice: ThinkingChoice): ApiThinkingLevel {
  switch (choice) {
    case 'low':
      return 'medium';
    case 'high':
      return 'xhigh';
    case 'medium':
    default:
      return 'high';
  }
}

export function sanitizeGroundingSources(
  rawSources: Array<{ url?: string; title?: string }>,
  limit = 10
): GroundingSource[] {
  const seen = new Set<string>();
  const clean: GroundingSource[] = [];

  for (const item of rawSources) {
    if (!item?.url || typeof item.url !== 'string') continue;
    let parsed: URL;
    try {
      parsed = new URL(item.url.trim());
    } catch {
      continue;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;

    const normalizedUrl = parsed.toString();
    if (seen.has(normalizedUrl)) continue;
    seen.add(normalizedUrl);

    const hostname = parsed.hostname.replace(/^www\./i, '');
    const title =
      typeof item.title === 'string' && item.title.trim().length > 0
        ? item.title.trim()
        : hostname;

    clean.push({ url: normalizedUrl, title, hostname });
    if (clean.length >= limit) break;
  }

  return clean;
}

export function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return trimmed;
}

function countJsonStringItems(section: string): number {
  let count = 0;
  let inString = false;
  let escaped = false;
  let depth = 0;
  for (let i = 0; i < section.length; i += 1) {
    const ch = section[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth <= 0) break;
    } else if (ch === '"' && depth === 1) {
      inString = true;
      count += 1;
    }
  }
  return count;
}

function countJsonObjectItems(section: string): number {
  let count = 0;
  let inString = false;
  let escaped = false;
  let arrayDepth = 0;
  let objDepth = 0;
  for (let i = 0; i < section.length; i += 1) {
    const ch = section[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      arrayDepth += 1;
    } else if (ch === ']') {
      arrayDepth -= 1;
      if (arrayDepth <= 0) break;
    } else if (ch === '{' && arrayDepth === 1) {
      if (objDepth === 0) count += 1;
      objDepth += 1;
    } else if (ch === '}' && arrayDepth === 1) {
      objDepth = Math.max(0, objDepth - 1);
    }
  }
  return count;
}

function sliceArrayAfterKey(text: string, key: string): string | null {
  const token = `"${key}"`;
  const keyIdx = text.indexOf(token);
  if (keyIdx === -1) return null;
  const bracketIdx = text.indexOf('[', keyIdx + token.length);
  if (bracketIdx === -1) return '';
  return text.slice(bracketIdx);
}

export function detectJsonProgress(
  partialJson: string,
  targets?: { flashcardCount?: number; quizCount?: number }
): {
  stage: GenerationStage;
  counts: GenerationCounts;
} {
  const maxFlashcards = targets?.flashcardCount ?? 5;
  const maxQuiz = targets?.quizCount ?? 5;
  const cleaned = extractJsonText(partialJson);
  const summarySlice = sliceArrayAfterKey(cleaned, 'summary');
  const termsSlice = sliceArrayAfterKey(cleaned, 'keyTerms');
  const cardsSlice = sliceArrayAfterKey(cleaned, 'flashcards');
  const quizSlice = sliceArrayAfterKey(cleaned, 'quiz');
  const planSlice = sliceArrayAfterKey(cleaned, 'studyPlan');

  const counts: GenerationCounts = {
    summary: summarySlice ? Math.min(5, countJsonStringItems(summarySlice)) : 0,
    keyTerms: termsSlice ? Math.min(6, countJsonObjectItems(termsSlice)) : 0,
    flashcards: cardsSlice ? Math.min(maxFlashcards, countJsonObjectItems(cardsSlice)) : 0,
    quiz: quizSlice ? Math.min(maxQuiz, countJsonObjectItems(quizSlice)) : 0,
    studyPlan: planSlice ? Math.min(3, countJsonObjectItems(planSlice)) : 0,
  };

  let stage: GenerationStage = 'writing_summary';
  if (planSlice !== null) {
    stage = 'writing_plan';
  } else if (quizSlice !== null) {
    stage = 'writing_quiz';
  } else if (cardsSlice !== null) {
    stage = 'writing_flashcards';
  } else if (termsSlice !== null) {
    stage = 'writing_terms';
  } else if (summarySlice !== null) {
    stage = 'writing_summary';
  }

  return { stage, counts };
}

export function formatSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function parseSseChunk(buffer: string): {
  events: Array<{ event: string; data: string }>;
  rest: string;
} {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const parts = normalized.split('\n\n');
  const rest = parts.pop() ?? '';
  const events: Array<{ event: string; data: string }> = [];

  for (const block of parts) {
    if (!block.trim()) continue;
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length > 0) {
      events.push({ event: eventName, data: dataLines.join('\n') });
    }
  }

  return { events, rest };
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function estimateReadMinutes(text: string): number {
  const words = countWords(text);
  if (words === 0) return 0;
  return Math.max(1, Math.round(words / 200));
}

export function upsertSavedSession(
  sessions: SavedStudySession[],
  incoming: SavedStudySession,
  limit: number = MAX_SAVED_SESSIONS
): SavedStudySession[] {
  const filtered = sessions.filter((s) => s.id !== incoming.id);
  return [incoming, ...filtered].slice(0, Math.max(1, limit));
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function validateTextNotes(raw: string): { valid: true; value: string } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please paste some class notes or upload a photo first.' };
  }
  if (trimmed.length < MIN_NOTES_LENGTH) {
    return {
      valid: false,
      error: `Add a bit more detail (at least ${MIN_NOTES_LENGTH} characters) so the study kit is accurate.`,
    };
  }
  if (trimmed.length > MAX_NOTES_LENGTH) {
    return {
      valid: false,
      error: `Notes are too long (${trimmed.length.toLocaleString()} characters). Keep them under ${MAX_NOTES_LENGTH.toLocaleString()} characters.`,
    };
  }
  return { valid: true, value: trimmed };
}

export function estimateBase64Bytes(base64: string): number {
  const cleaned = base64.replace(/\s+/g, '');
  if (!cleaned) return 0;
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
}

export function validateUploadedImage(
  image: unknown
): { valid: true; value: UploadedImagePayload } | { valid: false; error: string } {
  if (!image || typeof image !== 'object') {
    return { valid: false, error: 'Invalid image upload payload.' };
  }
  const candidate = image as Record<string, unknown>;
  const mimeType = typeof candidate.mimeType === 'string' ? candidate.mimeType.trim() : '';
  const base64 = typeof candidate.base64 === 'string' ? candidate.base64.trim() : '';
  const fileName = typeof candidate.fileName === 'string' ? candidate.fileName.slice(0, 160) : undefined;

  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return { valid: false, error: 'Please upload a PNG, JPG, or WebP image of your notes.' };
  }
  if (!base64 || !/^[A-Za-z0-9+/=]+$/.test(base64)) {
    return { valid: false, error: 'The uploaded image data could not be read. Try choosing the file again.' };
  }
  const byteSize = estimateBase64Bytes(base64);
  if (byteSize === 0 || byteSize > MAX_IMAGE_BYTES) {
    return { valid: false, error: 'Image must be smaller than 4 MB. Try a tighter crop or compressed photo.' };
  }

  return {
    valid: true,
    value: {
      base64,
      mimeType: mimeType as UploadedImagePayload['mimeType'],
      fileName,
      sizeBytes: byteSize,
    },
  };
}

export function formatFileSize(bytes: number): string {
  const safe = Math.max(0, Math.round(bytes));
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${Math.round(safe / 1024)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

export function classifyUploadFile(file: {
  type?: string;
  name?: string;
}): 'image' | 'pdf' | 'text' | 'unsupported' {
  const mime = (file.type || '').trim().toLowerCase();
  const name = (file.name || '').trim().toLowerCase();

  if (ALLOWED_IMAGE_MIME_TYPES.has(mime)) return 'image';
  if (ALLOWED_PDF_MIME_TYPES.has(mime)) return 'pdf';
  if (ALLOWED_TEXT_MIME_TYPES.has(mime)) return 'text';

  if (/\.(png|jpe?g|webp)$/.test(name)) return 'image';
  if (/\.pdf$/.test(name)) return 'pdf';
  if (/\.txt$/.test(name)) return 'text';

  return 'unsupported';
}

export function validateUploadedPdf(
  pdf: unknown
): { valid: true; value: UploadedPdfPayload } | { valid: false; error: string } {
  if (!pdf || typeof pdf !== 'object') {
    return { valid: false, error: 'Invalid PDF upload payload.' };
  }
  const candidate = pdf as Record<string, unknown>;
  const mimeType = typeof candidate.mimeType === 'string' ? candidate.mimeType.trim() : '';
  const base64 = typeof candidate.base64 === 'string' ? candidate.base64.trim() : '';
  const fileName =
    typeof candidate.fileName === 'string' ? candidate.fileName.slice(0, 160) : undefined;

  if (mimeType !== 'application/pdf') {
    return { valid: false, error: 'Please upload a valid PDF document (.pdf).' };
  }
  if (!base64 || !/^[A-Za-z0-9+/=]+$/.test(base64)) {
    return {
      valid: false,
      error: 'The uploaded PDF data could not be read. Try choosing the file again.',
    };
  }
  const byteSize = estimateBase64Bytes(base64);
  if (byteSize === 0 || byteSize > MAX_PDF_BYTES) {
    return {
      valid: false,
      error: 'PDF must be 4.3 MB or smaller. Try compressing it or splitting into fewer pages.',
    };
  }
  // Base64 encoding of "%PDF-" header starts with "JVBERi0"
  if (!base64.startsWith('JVBERi0')) {
    return {
      valid: false,
      error: 'This file does not appear to be a valid PDF document.',
    };
  }

  return {
    valid: true,
    value: {
      base64,
      mimeType: 'application/pdf',
      fileName,
      sizeBytes: byteSize,
    },
  };
}

export function validateTextFileContent(
  raw: string
): { valid: true; value: string } | { valid: false; error: string } {
  const withoutBom = raw.replace(/^\uFEFF/, '');
  const trimmed = withoutBom.trim();
  if (!trimmed) {
    return { valid: false, error: 'That .txt file is empty. Choose a file with class notes inside.' };
  }
  if (trimmed.length < MIN_NOTES_LENGTH) {
    return {
      valid: false,
      error: `That .txt file is too short (at least ${MIN_NOTES_LENGTH} characters required).`,
    };
  }
  if (trimmed.length > MAX_NOTES_LENGTH) {
    return {
      valid: false,
      error: `That .txt file has ${trimmed.length.toLocaleString()} characters. Keep it under ${MAX_NOTES_LENGTH.toLocaleString()} characters.`,
    };
  }
  return { valid: true, value: trimmed };
}

function asCleanString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function parseQuizArray(rawQuiz: unknown, expectedQuiz: number): QuizQuestion[] {
  const arr = Array.isArray(rawQuiz) ? rawQuiz : [];
  const quiz: QuizQuestion[] = arr
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const q = item as Record<string, unknown>;
      const question = asCleanString(q.question);

      const namedOpts = [
        asCleanString(q.optionA),
        asCleanString(q.optionB),
        asCleanString(q.optionC),
        asCleanString(q.optionD),
      ];
      const hasAllNamedOpts = namedOpts.every((opt) => opt.length > 0);
      const rawOpts = hasAllNamedOpts
        ? namedOpts
        : Array.isArray(q.options)
        ? q.options.map((o) => asCleanString(o)).filter(Boolean)
        : [];

      const correctIndex =
        typeof q.correctIndex === 'number' && Number.isInteger(q.correctIndex) ? q.correctIndex : -1;
      const explanation = asCleanString(q.explanation);
      if (!question || rawOpts.length !== 4 || correctIndex < 0 || correctIndex > 3) return null;
      return {
        id: `q-${idx + 1}`,
        question,
        options: [rawOpts[0], rawOpts[1], rawOpts[2], rawOpts[3]] as [string, string, string, string],
        correctIndex,
        explanation: explanation || 'Review this concept in your summary and flashcards.',
      };
    })
    .filter((item): item is QuizQuestion => item !== null)
    .slice(0, expectedQuiz);

  const minRequired = Math.max(1, Math.min(expectedQuiz, expectedQuiz <= 5 ? expectedQuiz : expectedQuiz - 2));
  if (quiz.length < minRequired) {
    throw new Error(
      `Generated quiz did not include enough valid multiple-choice questions (expected ${expectedQuiz}).`
    );
  }
  return quiz;
}

export function parseAndValidateQuizOnly(raw: unknown, expectedQuiz: QuizCount = 5): QuizQuestion[] {
  if (!raw || typeof raw !== 'object') {
    throw new Error('The AI response was not a valid quiz object.');
  }
  const obj = raw as Record<string, unknown>;
  return parseQuizArray(obj.quiz, expectedQuiz);
}

export function parseAndValidateStudyKit(
  raw: unknown,
  options?: { expectedFlashcards?: FlashcardCount; expectedQuiz?: QuizCount }
): StudyKit {
  const expectedFlashcards = options?.expectedFlashcards ?? 5;
  const expectedQuiz = options?.expectedQuiz ?? 5;

  if (!raw || typeof raw !== 'object') {
    throw new Error('The AI response was not a valid study kit object.');
  }

  const obj = raw as Record<string, unknown>;
  const title = asCleanString(obj.title, 'Study Kit');
  const subject = asCleanString(obj.subject, 'General Studies');

  const rawSummary = Array.isArray(obj.summary) ? obj.summary : [];
  const summary = rawSummary
    .map((item) => asCleanString(item))
    .filter((item) => item.length > 0)
    .slice(0, 5);

  if (summary.length < 3) {
    throw new Error('Generated summary did not contain at least 3 key takeaways.');
  }

  const rawKeyTerms = Array.isArray(obj.keyTerms) ? obj.keyTerms : [];
  const keyTerms = rawKeyTerms
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const entry = item as Record<string, unknown>;
      const term = asCleanString(entry.term);
      const definition = asCleanString(entry.definition);
      if (!term || !definition) return null;
      return { term, definition };
    })
    .filter((item): item is { term: string; definition: string } => item !== null)
    .slice(0, 8);

  const rawFlashcards = Array.isArray(obj.flashcards) ? obj.flashcards : [];
  const flashcards: Flashcard[] = rawFlashcards
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const card = item as Record<string, unknown>;
      const question = asCleanString(card.question);
      const answer = asCleanString(card.answer);
      const hint = asCleanString(card.hint);
      if (!question || !answer) return null;
      return {
        id: `fc-${idx + 1}`,
        question,
        answer,
        hint,
      };
    })
    .filter((item): item is Flashcard => item !== null)
    .slice(0, expectedFlashcards);

  const minFlashcards = Math.max(
    1,
    Math.min(expectedFlashcards, expectedFlashcards <= 5 ? expectedFlashcards : expectedFlashcards - 2)
  );
  if (flashcards.length < minFlashcards) {
    throw new Error(`Generated flashcards did not include enough cards (expected ${expectedFlashcards}).`);
  }

  const quiz = parseQuizArray(obj.quiz, expectedQuiz);

  const rawPlan = Array.isArray(obj.studyPlan) ? obj.studyPlan : [];
  const studyPlan: StudyPlanStep[] = rawPlan
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const step = item as Record<string, unknown>;
      const stepTitle = asCleanString(step.title);
      const action = asCleanString(step.action);
      const focusGoal = asCleanString(step.focusGoal);
      const durationRaw = typeof step.durationMinutes === 'number' ? Math.round(step.durationMinutes) : 10;
      const durationMinutes = Math.min(60, Math.max(2, durationRaw));
      if (!stepTitle || !action) return null;
      return {
        stepNumber: idx + 1,
        title: stepTitle,
        durationMinutes,
        action,
        focusGoal: focusGoal || 'Reinforce core understanding',
      };
    })
    .filter((item): item is StudyPlanStep => item !== null)
    .slice(0, 3);

  if (studyPlan.length < 3) {
    throw new Error('Generated study plan did not include 3 clear steps.');
  }

  return {
    title,
    subject,
    summary,
    keyTerms,
    flashcards,
    quiz,
    studyPlan,
  };
}

export function calculateQuizScore(
  quiz: QuizQuestion[],
  answers: Record<string, number>
): { correct: number; answered: number; total: number; percentage: number } {
  const total = quiz.length;
  let answered = 0;
  let correct = 0;
  for (const q of quiz) {
    const picked = answers[q.id];
    if (typeof picked === 'number') {
      answered += 1;
      if (picked === q.correctIndex) {
        correct += 1;
      }
    }
  }
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { correct, answered, total, percentage };
}

export function stepIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (current + delta + length) % length;
}

export function shuffleItems<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatStudyKitAsMarkdown(kit: StudyKit): string {
  const lines: string[] = [];
  lines.push(`# ${kit.title}`);
  lines.push(`Subject: ${kit.subject}`);
  lines.push('');
  lines.push('## Summary');
  for (const point of kit.summary) {
    lines.push(`- ${point}`);
  }
  if (kit.keyTerms.length > 0) {
    lines.push('');
    lines.push('## Key Terms');
    for (const term of kit.keyTerms) {
      lines.push(`- **${term.term}**: ${term.definition}`);
    }
  }
  lines.push('');
  lines.push('## Flashcards');
  kit.flashcards.forEach((card, idx) => {
    lines.push(`${idx + 1}. **Q:** ${card.question}`);
    lines.push(`   **A:** ${card.answer}`);
  });
  lines.push('');
  lines.push('## Quiz');
  const letters = ['A', 'B', 'C', 'D'];
  kit.quiz.forEach((q, idx) => {
    lines.push(`${idx + 1}. ${q.question}`);
    q.options.forEach((opt, optIdx) => {
      const marker = optIdx === q.correctIndex ? ' (Correct)' : '';
      lines.push(`   - ${letters[optIdx]}. ${opt}${marker}`);
    });
    lines.push(`   *Explanation:* ${q.explanation}`);
  });
  lines.push('');
  lines.push('## 3-Step Study Plan');
  kit.studyPlan.forEach((step) => {
    lines.push(`${step.stepNumber}. **${step.title}** (${step.durationMinutes} min) — ${step.action}`);
  });
  if (kit.sources && kit.sources.length > 0) {
    lines.push('');
    lines.push('## Sources');
    for (const source of kit.sources) {
      lines.push(`- [${source.title}](${source.url}) (${source.hostname})`);
    }
  }
  return lines.join('\n');
}

const PLACEHOLDER_API_KEYS = new Set<string>([
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY_HERE',
]);

/**
 * Resolves one or more Gemini API keys from environment variables in numeric order:
 * GEMINI_API_KEY, GEMINI_API_KEY1, GEMINI_API_KEY2, ..., GEMINI_API_KEY_N,
 * plus any comma/newline-separated keys in GEMINI_API_KEYS.
 */
export function resolveGeminiApiKeys(
  env: Record<string, string | undefined>
): string[] {
  const numberedEntries: Array<{ order: number; underscorePenalty: number; value: string }> = [];

  for (const [rawName, rawVal] of Object.entries(env)) {
    const match = rawName.match(/^GEMINI_API_KEY(_?)(\d+)?$/);
    if (!match) continue;
    const trimmed = typeof rawVal === 'string' ? rawVal.trim() : '';
    if (!trimmed || PLACEHOLDER_API_KEYS.has(trimmed.toUpperCase())) continue;

    const order = match[2] ? Number.parseInt(match[2], 10) : 0;
    const underscorePenalty = match[1] ? 1 : 0;
    numberedEntries.push({ order, underscorePenalty, value: trimmed });
  }

  numberedEntries.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.underscorePenalty - b.underscorePenalty;
  });

  const keys: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (candidate: string) => {
    const trimmed = candidate.trim();
    if (!trimmed || PLACEHOLDER_API_KEYS.has(trimmed.toUpperCase())) return;
    if (seen.has(trimmed)) return;
    seen.add(trimmed);
    keys.push(trimmed);
  };

  for (const entry of numberedEntries) {
    pushUnique(entry.value);
  }

  const extraList = typeof env.GEMINI_API_KEYS === 'string' ? env.GEMINI_API_KEYS : '';
  if (extraList) {
    for (const part of extraList.split(/[\r\n,;]+/)) {
      pushUnique(part);
    }
  }

  return keys;
}
