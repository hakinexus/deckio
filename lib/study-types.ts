export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  hint: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface StudyPlanStep {
  stepNumber: number;
  title: string;
  durationMinutes: number;
  action: string;
  focusGoal: string;
}

export type StudyMode = 'balanced' | 'exam' | 'simple';

export type ThinkingChoice = 'low' | 'medium' | 'high';

export type ApiThinkingLevel = 'medium' | 'high' | 'xhigh';

export type FlashcardCount = 5 | 10 | 15 | 20 | 30;

export type QuizCount = 5 | 10 | 15 | 20;

export type GenerationStage =
  | 'preparing'
  | 'searching'
  | 'thinking'
  | 'writing_summary'
  | 'writing_terms'
  | 'writing_flashcards'
  | 'writing_quiz'
  | 'writing_plan'
  | 'validating';

export interface GenerationCounts {
  summary: number;
  keyTerms: number;
  flashcards: number;
  quiz: number;
  studyPlan: number;
}

export interface GenerationProgressEvent {
  stage: GenerationStage;
  label: string;
  detail?: string;
  elapsedMs: number;
  searchQueriesUsed?: number;
  searchFallback?: boolean;
  searchNotice?: string;
  counts?: GenerationCounts;
}

export interface GenerationMeta {
  model: 'gemini-helium';
  thinkingChoice: ThinkingChoice;
  apiThinkingLevel: ApiThinkingLevel;
  searchRequested: boolean;
  searchQueriesUsed: number;
  searchFallback: boolean;
  searchNotice?: string;
  durationMs: number;
}

export interface GroundingSource {
  url: string;
  title: string;
  hostname: string;
}

export interface StudyKit {
  title: string;
  subject: string;
  summary: string[];
  keyTerms: Array<{ term: string; definition: string }>;
  flashcards: Flashcard[];
  quiz: QuizQuestion[];
  studyPlan: StudyPlanStep[];
  sources?: GroundingSource[];
  thinkingChoice?: ThinkingChoice;
  webSearchUsed?: boolean;
  mathMode?: boolean;
  requestedFlashcardCount?: FlashcardCount;
  requestedQuizCount?: QuizCount;
  generationMeta?: GenerationMeta;
}

export interface SavedStudySession {
  id: string;
  createdAt: number;
  studyMode: StudyMode;
  kit: StudyKit;
}

export type StudyTab = 'summary' | 'flashcards' | 'quiz' | 'plan';

export type InputMode = 'text' | 'image';

export interface UploadedImagePayload {
  id?: string;
  base64: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  fileName?: string;
  sizeBytes?: number;
}

export interface UploadedPdfPayload {
  base64: string;
  mimeType: 'application/pdf';
  fileName?: string;
  sizeBytes?: number;
}

export interface ExistingKitContext {
  title: string;
  subject: string;
  summary: string[];
  keyTerms: Array<{ term: string; definition: string }>;
}

export interface StudyApiRequest {
  notes?: string;
  image?: UploadedImagePayload;
  images?: UploadedImagePayload[];
  pdf?: UploadedPdfPayload;
  studyMode?: StudyMode;
  thinkingChoice?: ThinkingChoice;
  useWebSearch?: boolean;
  flashcardCount?: FlashcardCount;
  quizCount?: QuizCount;
  mathMode?: boolean;
  action?: 'full' | 'quiz_only';
  existingKitContext?: ExistingKitContext;
  stream?: boolean;
}
