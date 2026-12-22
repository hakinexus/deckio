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
  base64: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  fileName?: string;
}

export interface StudyApiRequest {
  notes?: string;
  image?: UploadedImagePayload;
  studyMode?: StudyMode;
  thinkingChoice?: ThinkingChoice;
  useWebSearch?: boolean;
}
