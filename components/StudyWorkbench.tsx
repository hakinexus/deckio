'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertCircle,
  BookMarked,
  Check,
  Download,
  HelpCircle,
  Layers,
  ListChecks,
  RefreshCw,
} from 'lucide-react';
import Header from '@/components/Header';
import InputPanel from '@/components/InputPanel';
import ResultsSkeleton from '@/components/ResultsSkeleton';
import SummaryView from '@/components/SummaryView';
import FlashcardsView from '@/components/FlashcardsView';
import QuizView from '@/components/QuizView';
import StudyPlanView from '@/components/StudyPlanView';
import { SAMPLE_NOTES, type SampleNoteSet } from '@/lib/sample-notes';
import type {
  InputMode,
  StudyKit,
  StudyTab,
  UploadedImagePayload,
} from '@/lib/study-types';
import {
  formatStudyKitAsMarkdown,
  validateTextNotes,
} from '@/lib/study-utils';

const TABS: Array<{ id: StudyTab; label: string; icon: typeof BookMarked }> = [
  { id: 'summary', label: 'Summary', icon: BookMarked },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'quiz', label: 'Quiz', icon: HelpCircle },
  { id: 'plan', label: 'Study Plan', icon: ListChecks },
];

const EMPTY_PREVIEW_ITEMS = [
  {
    num: '01',
    title: 'Concise Summary',
    desc: '3 to 5 high-signal bullet takeaways plus key terms extracted straight from your notes.',
  },
  {
    num: '02',
    title: '5 Flip Flashcards',
    desc: 'Active-recall cards with flip animation, hints, shuffling, and known-card tracking.',
  },
  {
    num: '03',
    title: '5-Question Quiz',
    desc: 'Multiple-choice questions with instant feedback, clear explanations, and a final score.',
  },
  {
    num: '04',
    title: '3-Step Study Plan',
    desc: 'A bite-sized, timed checklist focused on the trickiest ideas in your material.',
  },
];

const THEME_STORAGE_KEY = 'studysnap-theme';
const themeListeners = new Set<() => void>();

function readClientTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function subscribeTheme(callback: () => void) {
  themeListeners.add(callback);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) callback();
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    themeListeners.delete(callback);
    window.removeEventListener('storage', handleStorage);
  };
}

export default function StudyWorkbench() {
  const theme = useSyncExternalStore<'light' | 'dark'>(
    subscribeTheme,
    readClientTheme,
    () => 'light'
  );
  const [mode, setMode] = useState<InputMode>('text');
  const [notes, setNotes] = useState('');
  const [image, setImage] = useState<UploadedImagePayload | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [selectedSampleId, setSelectedSampleId] = useState<SampleNoteSet['id'] | null>(null);

  const [activeTab, setActiveTab] = useState<StudyTab>('summary');
  const [studyKit, setStudyKit] = useState<StudyKit | null>(null);
  const [kitVersion, setKitVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Interactive per-kit state
  const [knownCardIds, setKnownCardIds] = useState<string[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [downloaded, setDownloaded] = useState(false);

  const resultsSectionRef = useRef<HTMLElement>(null);

  // Synchronize HTML class with active theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  function handleToggleTheme() {
    const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark';
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
    document.documentElement.classList.toggle('dark', next === 'dark');
    themeListeners.forEach((listener) => listener());
  }

  function handleLoadSample(sample: SampleNoteSet) {
    setMode('text');
    setNotes(sample.notes);
    setSelectedSampleId(sample.id);
    setImage(null);
    setImagePreviewUrl(null);
    setValidationError(null);
    setApiError(null);
  }

  function handleClearAll() {
    setNotes('');
    setImage(null);
    setImagePreviewUrl(null);
    setSelectedSampleId(null);
    setValidationError(null);
    setApiError(null);
  }

  function handleSelectTab(tab: StudyTab) {
    setActiveTab(tab);
    if (window.innerWidth < 1024 && resultsSectionRef.current) {
      resultsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleToggleKnownCard(id: string) {
    setKnownCardIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSelectQuizAnswer(questionId: string, optionIndex: number) {
    setQuizAnswers((prev) => ({
      ...prev,
      [questionId]: optionIndex,
    }));
  }

  function handleToggleStudyStep(stepNumber: number) {
    setCompletedSteps((prev) =>
      prev.includes(stepNumber)
        ? prev.filter((item) => item !== stepNumber)
        : [...prev, stepNumber]
    );
  }

  function handleDownloadMarkdown() {
    if (!studyKit) return;
    const markdown = formatStudyKitAsMarkdown(studyKit);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = studyKit.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    link.href = url;
    link.download = `${safeName || 'studysnap-kit'}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2000);
  }

  async function handleGenerate() {
    setValidationError(null);
    setApiError(null);

    if (mode === 'text') {
      const check = validateTextNotes(notes);
      if (!check.valid) {
        setValidationError(check.error);
        return;
      }
    } else if (!image) {
      setValidationError('Please upload a photo of your notes or switch to Paste Notes.');
      return;
    }

    setIsLoading(true);

    if (window.innerWidth < 1024 && resultsSectionRef.current) {
      resultsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    try {
      const payload =
        mode === 'image' && image
          ? { image, notes: notes.trim() || undefined }
          : { notes: notes.trim() };

      const response = await fetch('/api/study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as
        | { studyKit?: StudyKit; error?: string }
        | null;

      if (!response.ok || !data?.studyKit) {
        setApiError(
          data?.error ||
            'Something went wrong while building your study kit. Please try again.'
        );
        return;
      }

      setStudyKit(data.studyKit);
      setKitVersion((prev) => prev + 1);
      setKnownCardIds([]);
      setQuizAnswers({});
      setCompletedSteps([]);
      setActiveTab('summary');
    } catch {
      setApiError(
        'Could not reach the StudySnap AI server. Check your connection and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="flex min-h-screen flex-col bg-[var(--canvas)] text-[var(--ink)]">
        <Header
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-12 pt-7 sm:px-6 sm:pt-9 lg:px-8">
          {/* Compact Editorial Hero */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="mb-6 max-w-3xl sm:mb-8"
          >
            <h1 className="text-balance font-display text-[clamp(1.85rem,3.4vw,2.75rem)] font-bold leading-[1.08] tracking-tight text-[var(--ink)]">
              Turn messy notes into an active study kit.
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-[var(--ink-secondary)] sm:text-base">
              Paste class notes or upload a textbook photo to generate a crisp summary, 5 flip flashcards, a scored quiz, and a 3-step study plan.
            </p>
          </motion.div>

          {/* Two-Zone Study Desk */}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-6">
            {/* Left Zone: Input Panel */}
            <div className="flex flex-col lg:sticky lg:top-20 lg:col-span-5">
              <InputPanel
                mode={mode}
                onModeChange={setMode}
                notes={notes}
                onNotesChange={(value) => {
                  setNotes(value);
                  if (selectedSampleId) setSelectedSampleId(null);
                }}
                image={image}
                imagePreviewUrl={imagePreviewUrl}
                onImageSelected={(payload, previewUrl) => {
                  setImage(payload);
                  setImagePreviewUrl(previewUrl);
                }}
                onImageClear={() => {
                  setImage(null);
                  setImagePreviewUrl(null);
                }}
                selectedSampleId={selectedSampleId}
                onLoadSample={handleLoadSample}
                onClearAll={handleClearAll}
                onGenerate={handleGenerate}
                isLoading={isLoading}
                validationError={validationError}
                onValidationError={setValidationError}
              />
            </div>

            {/* Right Zone: Tabbed Results Panel */}
            <section
              ref={resultsSectionRef}
              aria-label="Study kit results"
              className="flex min-h-[480px] flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] lg:col-span-7"
            >
              {/* Results Header & Tabs */}
              <div className="flex flex-col gap-3 border-b border-[var(--border)] px-4 pt-4 sm:px-6 sm:pt-5">
                {studyKit && !isLoading && (
                  <div className="flex items-start justify-between gap-3 pb-1">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--accent-text)]">
                        {studyKit.subject}
                      </p>
                      <h2 className="mt-0.5 text-balance font-display text-lg font-semibold leading-snug text-[var(--ink)] sm:text-xl">
                        {studyKit.title}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadMarkdown}
                      className="flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                    >
                      {downloaded ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Export .md</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                <div
                  role="tablist"
                  aria-label="Study kit views"
                  className="-mb-px flex items-center gap-1 overflow-x-auto sm:gap-2"
                >
                  {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        id={`results-tab-${tab.id}`}
                        aria-selected={isActive}
                        aria-controls={`results-panel-${tab.id}`}
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors duration-150 sm:text-sm ${
                          isActive
                            ? 'border-[var(--accent)] text-[var(--ink)]'
                            : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Panel Body */}
              <div
                role="tabpanel"
                id={`results-panel-${activeTab}`}
                aria-labelledby={`results-tab-${activeTab}`}
                className="flex flex-1 flex-col p-5 sm:p-6"
              >
                {isLoading ? (
                  <ResultsSkeleton activeTab={activeTab} />
                ) : apiError ? (
                  <div
                    role="alert"
                    className="my-auto flex flex-col items-start gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] p-5"
                  >
                    <div className="flex items-start gap-3">
                      <AlertCircle
                        className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger)]"
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-[var(--danger)]">
                          Couldn&apos;t generate your study kit
                        </h3>
                        <p className="text-sm leading-relaxed text-[var(--ink)]">
                          {apiError}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerate}
                      className="flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Try Again</span>
                    </button>
                  </div>
                ) : !studyKit ? (
                  <div className="flex flex-1 flex-col justify-between gap-6 py-1">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                        Ready when your notes are
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--ink-secondary)]">
                        Once you click <span className="font-medium text-[var(--ink)]">Generate Study Kit</span>, Gemini builds all four study tools in one pass.
                      </p>

                      <ol className="mt-5 divide-y divide-[var(--border)] border-y border-[var(--border)]">
                        {EMPTY_PREVIEW_ITEMS.map((item) => (
                          <li key={item.num} className="flex items-baseline gap-4 py-3.5">
                            <span className="font-mono-nums w-6 shrink-0 text-xs font-semibold text-[var(--accent-text)]">
                              {item.num}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--ink)]">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                                {item.desc}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-[var(--ink-muted)]">
                        No account needed. Notes are processed securely via server API.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleLoadSample(SAMPLE_NOTES[0])}
                        className="text-xs font-semibold text-[var(--accent-text)] underline-offset-4 hover:underline"
                      >
                        Load AP Biology sample
                      </button>
                    </div>
                  </div>
                ) : (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeTab}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    >
                      {activeTab === 'summary' && <SummaryView kit={studyKit} />}
                      {activeTab === 'flashcards' && (
                        <FlashcardsView
                          key={`fc-${kitVersion}`}
                          cards={studyKit.flashcards}
                          knownIds={knownCardIds}
                          onToggleKnown={handleToggleKnownCard}
                        />
                      )}
                      {activeTab === 'quiz' && (
                        <QuizView
                          key={`qz-${kitVersion}`}
                          questions={studyKit.quiz}
                          answers={quizAnswers}
                          onSelectAnswer={handleSelectQuizAnswer}
                          onResetQuiz={() => setQuizAnswers({})}
                          onGoToFlashcards={() => setActiveTab('flashcards')}
                        />
                      )}
                      {activeTab === 'plan' && (
                        <StudyPlanView
                          steps={studyKit.studyPlan}
                          completedSteps={completedSteps}
                          onToggleStep={handleToggleStudyStep}
                          onResetPlan={() => setCompletedSteps([])}
                        />
                      )}
                    </motion.div>
                  </AnimatePresence>
                )}
              </div>
            </section>
          </div>
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-[var(--border)] bg-[var(--canvas)]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--ink-muted)] sm:px-6 lg:px-8">
            <span>StudySnap AI · Built for students and fast exam review</span>
            <span>No sign-in or database required</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
