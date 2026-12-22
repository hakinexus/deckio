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

export interface StudyKit {
  title: string;
  subject: string;
  summary: string[];
  keyTerms: Array<{ term: string; definition: string }>;
  flashcards: Flashcard[];
  quiz: QuizQuestion[];
  studyPlan: StudyPlanStep[];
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
}
