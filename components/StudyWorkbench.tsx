'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  BookMarked,
  Check,
  Download,
  Globe,
  HelpCircle,
  History,
  Layers,
  ListChecks,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import Header from '@/components/Header';
import HeroSection from '@/components/HeroSection';
import InputPanel, { type ImageAttachmentItem } from '@/components/InputPanel';
import ResultsSkeleton from '@/components/ResultsSkeleton';
import SummaryView from '@/components/SummaryView';
import FlashcardsView from '@/components/FlashcardsView';
import QuizView from '@/components/QuizView';
import StudyPlanView from '@/components/StudyPlanView';
import {
  DEFAULT_THEME,
  type ThemeId,
  getThemeMeta,
} from '@/lib/themes';
import type {
  FlashcardCount,
  GenerationProgressEvent,
  InputMode,
  QuizCount,
  QuizQuestion,
  SavedStudySession,
  StudyKit,
  StudyMode,
  StudyTab,
  ThinkingChoice,
  UploadedPdfPayload,
} from '@/lib/study-types';
import {
  MAX_COMBINED_UPLOAD_BYTES,
  MAX_IMAGES_COUNT,
  MAX_NOTES_LENGTH,
  calculateCombinedUploadBytes,
  calculateQuizScore,
  formatFileSize,
  formatStudyKitAsMarkdown,
  parseSseChunk,
  upsertSavedSession,
  validateTextNotes,
} from '@/lib/study-utils';

const THEME_STORAGE_KEY = 'deckio-theme-v1';
const HISTORY_STORAGE_KEY = 'deckio-history-v1';
const SEARCH_UNAVAILABLE_TOAST = "Google Search isn't available at the moment (^o^)/";

const themeListeners = new Set<() => void>();

function readClientTheme(): ThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME;
  try {
    const saved =
      window.localStorage.getItem(THEME_STORAGE_KEY) ||
      window.localStorage.getItem('studysnap-theme-v3');
    if (saved === 'obsidian' || saved === 'studio' || saved === 'paper' || saved === 'forest') {
      return saved;
    }
    return DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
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

function applyThemeToDom(themeId: ThemeId) {
  const meta = getThemeMeta(themeId);
  document.documentElement.setAttribute('data-theme', meta.id);
  document.documentElement.classList.toggle('dark', meta.isDark);
}

const historyListeners = new Set<() => void>();
let historyCacheRaw: string | null = null;
let historyCacheParsed: SavedStudySession[] = [];

function readHistory(): SavedStudySession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      window.localStorage.getItem(HISTORY_STORAGE_KEY) ||
      window.localStorage.getItem('studysnap-history-v1');
    if (raw === historyCacheRaw) return historyCacheParsed;
    historyCacheRaw = raw;
    if (!raw) {
      historyCacheParsed = [];
      return historyCacheParsed;
    }
    const parsed = JSON.parse(raw);
    historyCacheParsed = Array.isArray(parsed) ? parsed : [];
    return historyCacheParsed;
  } catch {
    return [];
  }
}

function writeHistory(next: SavedStudySession[]) {
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(HISTORY_STORAGE_KEY, raw);
    historyCacheRaw = raw;
    historyCacheParsed = next;
  } catch {
    // Ignore storage quota or restricted iframe errors
  }
  historyListeners.forEach((listener) => listener());
}

function subscribeHistory(callback: () => void) {
  historyListeners.add(callback);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === HISTORY_STORAGE_KEY) callback();
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    historyListeners.delete(callback);
    window.removeEventListener('storage', handleStorage);
  };
}

const TABS: Array<{ id: StudyTab; label: string; icon: typeof BookMarked }> = [
  { id: 'summary', label: 'Summary', icon: BookMarked },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'quiz', label: 'Quiz', icon: HelpCircle },
  { id: 'plan', label: 'Study Plan', icon: ListChecks },
];

const STUDY_MODES: Array<{ id: StudyMode; label: string; title: string }> = [
  { id: 'balanced', label: 'Balanced', title: 'Blend explanations and active recall' },
  { id: 'exam', label: 'Exam Prep', title: 'Focus on traps, formulas, and harder quiz distractors' },
  { id: 'simple', label: 'Simple', title: 'Plain language and everyday analogies' },
];

const EMPTY_HISTORY: SavedStudySession[] = [];

function buildSavedSession(kit: StudyKit, studyMode: StudyMode): SavedStudySession {
  const timestamp = Date.now();
  const slug = kit.title.slice(0, 12).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    id: `${timestamp}-${slug || 'kit'}`,
    createdAt: timestamp,
    studyMode,
    kit,
  };
}

export default function StudyWorkbench() {
  const themeId = useSyncExternalStore<ThemeId>(
    subscribeTheme,
    readClientTheme,
    () => DEFAULT_THEME
  );
  const savedSessions = useSyncExternalStore<SavedStudySession[]>(
    subscribeHistory,
    readHistory,
    () => EMPTY_HISTORY
  );

  const [mode, setMode] = useState<InputMode>('text');
  const [studyMode, setStudyMode] = useState<StudyMode>('balanced');
  const [thinkingChoice, setThinkingChoice] = useState<ThinkingChoice>('medium');
  const [flashcardCount, setFlashcardCount] = useState<FlashcardCount>(5);
  const [quizCount, setQuizCount] = useState<QuizCount>(5);
  const useWebSearch = false;
  const mathMode = true;
  const [notes, setNotes] = useState('');
  const [images, setImages] = useState<ImageAttachmentItem[]>([]);
  const [pdf, setPdf] = useState<UploadedPdfPayload | null>(null);
  const [loadedTextFileName, setLoadedTextFileName] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<StudyTab>('summary');
  const [studyKit, setStudyKit] = useState<StudyKit | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [kitHasLiveSource, setKitHasLiveSource] = useState(false);
  const [kitVersion, setKitVersion] = useState(0);
  const [quizVersion, setQuizVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isRegeneratingQuiz, setIsRegeneratingQuiz] = useState(false);
  const [quizRegenError, setQuizRegenError] = useState<string | null>(null);
  const [generationProgress, setGenerationProgress] =
    useState<GenerationProgressEvent | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [knownCardIds, setKnownCardIds] = useState<string[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [downloaded, setDownloaded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const deskRef = useRef<HTMLDivElement>(null);
  const resultsSectionRef = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const historyMenuRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const quizAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  function showToast(message: string) {
    setToastMessage(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3600);
  }

  useEffect(() => {
    applyThemeToDom(themeId);
  }, [themeId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      quizAbortRef.current?.abort();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!historyOpen) return;
    function handleOutside(event: MouseEvent) {
      if (historyMenuRef.current && !historyMenuRef.current.contains(event.target as Node)) {
        setHistoryOpen(false);
      }
    }
    function handleEsc(event: KeyboardEvent) {
      if (event.key === 'Escape') setHistoryOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [historyOpen]);

  function handleSelectTheme(nextTheme: ThemeId) {
    const commit = () => {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      } catch {
        // Ignore storage write errors
      }
      applyThemeToDom(nextTheme);
      themeListeners.forEach((listener) => listener());
    };

    const docWithTransition = document as Document & {
      startViewTransition?: (cb: () => void) => void;
    };
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!reducedMotion && typeof docWithTransition.startViewTransition === 'function') {
      docWithTransition.startViewTransition(commit);
    } else {
      commit();
    }
  }

  function scrollToDeskAndFocus() {
    deskRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      if (mode === 'text') textareaRef.current?.focus();
    }, 320);
  }

  function openPhotoUploader() {
    setMode('image');
    setValidationError(null);
    deskRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleClearAll() {
    setNotes('');
    setImages([]);
    setPdf(null);
    setLoadedTextFileName(null);
    setValidationError(null);
    setApiError(null);
  }

  function handleSelectTab(tab: StudyTab) {
    setActiveTab(tab);
    resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function handleLoadSession(session: SavedStudySession) {
    quizAbortRef.current?.abort();
    quizAbortRef.current = null;
    setIsRegeneratingQuiz(false);
    setQuizRegenError(null);
    setStudyKit(session.kit);
    setActiveSessionId(session.id);
    setKitHasLiveSource(false);
    setStudyMode(session.studyMode);
    if (session.kit.requestedFlashcardCount) {
      setFlashcardCount(session.kit.requestedFlashcardCount);
    }
    if (session.kit.requestedQuizCount) {
      setQuizCount(session.kit.requestedQuizCount);
    }
    setKitVersion((prev) => prev + 1);
    setQuizVersion((prev) => prev + 1);
    setKnownCardIds([]);
    setQuizAnswers({});
    setCompletedSteps([]);
    setApiError(null);
    setActiveTab('summary');
    setHistoryOpen(false);
    resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function handleDeleteSession(id: string) {
    writeHistory(savedSessions.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      setActiveSessionId(null);
    }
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
    link.download = `${safeName || 'deckio-kit'}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2000);
  }

  function handleCancelGenerate() {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
    setGenerationProgress(null);
  }

  function applyCompletedKit(kit: StudyKit) {
    const session = buildSavedSession(kit, studyMode);
    setStudyKit(kit);
    setActiveSessionId(session.id);
    setKitHasLiveSource(true);
    setKitVersion((prev) => prev + 1);
    setQuizVersion((prev) => prev + 1);
    setQuizRegenError(null);
    setKnownCardIds([]);
    setQuizAnswers({});
    setCompletedSteps([]);
    setActiveTab('summary');

    writeHistory(upsertSavedSession(savedSessions, session));
  }

  async function handleRegenerateQuiz(targetCount: QuizCount) {
    if (!studyKit) return;

    quizAbortRef.current?.abort();
    const controller = new AbortController();
    quizAbortRef.current = controller;

    setIsRegeneratingQuiz(true);
    setQuizRegenError(null);

    try {
      const hasFiles = Boolean(pdf) || images.length > 0;
      const trimmedNotes = notes.trim();
      const useLiveSources = kitHasLiveSource && (hasFiles || trimmedNotes.length > 0);

      const requestBody = {
        action: 'quiz_only' as const,
        quizCount: targetCount,
        mathMode: true,
        studyMode,
        thinkingChoice,
        useWebSearch: false,
        notes: useLiveSources && trimmedNotes ? trimmedNotes : undefined,
        pdf: useLiveSources && pdf ? pdf : undefined,
        images:
          useLiveSources && images.length > 0
            ? images.map((item) => item.payload)
            : undefined,
        existingKitContext: {
          title: studyKit.title,
          subject: studyKit.subject,
          summary: studyKit.summary,
          keyTerms: studyKit.keyTerms,
        },
      };

      const response = await fetch('/api/study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as
        | { quiz?: QuizQuestion[]; requestedQuizCount?: QuizCount; error?: string }
        | null;

      if (!response.ok || !Array.isArray(data?.quiz) || data.quiz.length === 0) {
        setQuizRegenError(
          data?.error || 'Could not regenerate quiz questions right now. Please try again.'
        );
        return;
      }

      const updatedKit: StudyKit = {
        ...studyKit,
        quiz: data.quiz,
        requestedQuizCount: data.requestedQuizCount ?? targetCount,
      };

      setStudyKit(updatedKit);
      setQuizCount(data.requestedQuizCount ?? targetCount);
      setQuizAnswers({});
      setQuizVersion((prev) => prev + 1);

      if (activeSessionId) {
        const nextHistory = savedSessions.map((session) =>
          session.id === activeSessionId ? { ...session, kit: updatedKit } : session
        );
        writeHistory(nextHistory);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (controller.signal.aborted) return;
      setQuizRegenError(
        'Could not reach the Deckio server. Check your connection and try again.'
      );
    } finally {
      if (quizAbortRef.current === controller) {
        quizAbortRef.current = null;
        setIsRegeneratingQuiz(false);
      }
    }
  }

  async function handleGenerate() {
    setValidationError(null);
    setApiError(null);
    setQuizRegenError(null);

    const hasFiles = Boolean(pdf) || images.length > 0;
    const trimmedNotes = notes.trim();

    if (!hasFiles) {
      if (mode === 'text' || trimmedNotes.length > 0) {
        const check = validateTextNotes(notes);
        if (!check.valid) {
          setValidationError(check.error);
          return;
        }
      } else {
        setValidationError(
          'Please attach a PDF, .txt file, or photo, or switch to Paste Notes.'
        );
        return;
      }
    } else {
      if (notes.length > MAX_NOTES_LENGTH) {
        setValidationError(
          `Notes are too long (${notes.length.toLocaleString()} / ${MAX_NOTES_LENGTH.toLocaleString()} chars).`
        );
        return;
      }
      const totalBytes = calculateCombinedUploadBytes(
        pdf,
        images.map((item) => item.payload)
      );
      if (totalBytes > MAX_COMBINED_UPLOAD_BYTES) {
        setValidationError(
          `Combined uploads are ${formatFileSize(totalBytes)}, over the ${formatFileSize(
            MAX_COMBINED_UPLOAD_BYTES
          )} limit. Remove a file to continue.`
        );
        return;
      }
    }

    abortRef.current?.abort();
    quizAbortRef.current?.abort();
    quizAbortRef.current = null;
    setIsRegeneratingQuiz(false);

    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setGenerationProgress({
      stage: 'preparing',
      label: useWebSearch
        ? 'Checking materials & live search (max 1)'
        : 'Reading and validating your materials',
      detail: useWebSearch
        ? 'Auto-continues from your materials if search is unavailable.'
        : `Building ${flashcardCount} flashcards & ${quizCount} quiz questions.`,
      elapsedMs: 0,
      searchQueriesUsed: 0,
      searchFallback: false,
    });

    if (window.innerWidth < 1024 && resultsSectionRef.current) {
      resultsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    try {
      const payload = {
        notes: trimmedNotes || undefined,
        pdf: pdf || undefined,
        images: images.length > 0 ? images.map((item) => item.payload) : undefined,
        studyMode,
        thinkingChoice,
        useWebSearch,
        flashcardCount,
        quizCount,
        mathMode,
        stream: true,
      };

      const response = await fetch('/api/study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') || '';

      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let completed = false;
        let receivedError = false;

        const handleEvents = (events: Array<{ event: string; data: string }>) => {
          for (const evt of events) {
            if (!evt.data) continue;
            if (evt.event === 'progress') {
              try {
                const progressEvent = JSON.parse(evt.data) as GenerationProgressEvent;
                if (progressEvent?.stage) {
                  setGenerationProgress(progressEvent);
                }
              } catch {
                // Ignore malformed progress frames
              }
            } else if (evt.event === 'complete') {
              try {
                const donePayload = JSON.parse(evt.data) as { studyKit?: StudyKit };
                if (donePayload?.studyKit) {
                  completed = true;
                  applyCompletedKit(donePayload.studyKit);
                }
              } catch {
                // Handled below if completed stays false
              }
            } else if (evt.event === 'error') {
              receivedError = true;
              try {
                const errPayload = JSON.parse(evt.data) as { error?: string };
                setApiError(
                  errPayload?.error ||
                    'Something went wrong while building your study kit. Please try again.'
                );
              } catch {
                setApiError(
                  'Something went wrong while building your study kit. Please try again.'
                );
              }
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parsed = parseSseChunk(buffer);
          buffer = parsed.rest;
          handleEvents(parsed.events);
        }

        buffer += decoder.decode();
        if (buffer.trim()) {
          const trailing = parseSseChunk(`${buffer}\n\n`);
          handleEvents(trailing.events);
        }

        if (!completed && !receivedError && !controller.signal.aborted) {
          setApiError(
            'The study kit stream ended unexpectedly. Please try generating again.'
          );
        }
        return;
      }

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

      applyCompletedKit(data.studyKit);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (controller.signal.aborted) {
        return;
      }
      setApiError(
        'Could not reach the Deckio server. Check your connection and try again.'
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsLoading(false);
        setGenerationProgress(null);
      }
    }
  }

  const quizScore = studyKit ? calculateQuizScore(studyKit.quiz, quizAnswers) : null;

  function getTabProgress(tabId: StudyTab): string | null {
    if (!studyKit) return null;
    if (tabId === 'flashcards') return `${knownCardIds.length}/${studyKit.flashcards.length}`;
    if (tabId === 'quiz' && quizScore) {
      return quizScore.answered > 0 ? `${quizScore.correct}/${studyKit.quiz.length}` : null;
    }
    if (tabId === 'plan') return `${completedSteps.length}/${studyKit.studyPlan.length}`;
    return `${studyKit.summary.length}`;
  }

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="flex min-h-screen flex-col text-[var(--ink)]">
        <Header
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          themeId={themeId}
          onSelectTheme={handleSelectTheme}
        />

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-16 sm:px-6 lg:px-8">
          <HeroSection
            onStartTyping={scrollToDeskAndFocus}
            onUploadPhoto={openPhotoUploader}
            activeTab={activeTab}
            onSelectSection={handleSelectTab}
          />

          {/* Studio Utility Toolbar */}
          <div
            ref={deskRef}
            className="mb-4 flex scroll-mt-24 flex-col gap-3 border-t border-[var(--border)] pt-6 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center justify-between gap-2.5 sm:justify-start">
              <span className="shrink-0 text-xs font-semibold text-[var(--ink-muted)]">
                Study depth
              </span>
              <div
                role="radiogroup"
                aria-label="Study depth mode"
                className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1"
              >
                {STUDY_MODES.map((item) => {
                  const selected = studyMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      title={item.title}
                      onClick={() => setStudyMode(item.id)}
                      className={`relative min-h-[32px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors sm:px-3 ${
                        selected
                          ? 'text-[var(--ink)]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="study-mode-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-lg bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/35"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Session History Popover */}
            <div ref={historyMenuRef} className="relative self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setHistoryOpen((prev) => !prev)}
                aria-expanded={historyOpen}
                aria-haspopup="dialog"
                className="flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
              >
                <History className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                <span>Saved Kits</span>
                <span className="font-mono-nums text-[var(--accent-text)]">
                  {savedSessions.length}
                </span>
              </button>

              <AnimatePresence>
                {historyOpen && (
                  <motion.div
                    role="dialog"
                    aria-label="Saved study kits from this browser"
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] origin-top-right rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-2 shadow-[var(--shadow-float)]"
                  >
                    <div className="flex items-center justify-between px-2.5 pb-2 pt-1">
                      <p className="text-xs font-semibold text-[var(--ink)]">
                        Recent Study Kits
                      </p>
                      <span className="text-[11px] text-[var(--ink-muted)]">Stored locally</span>
                    </div>

                    {savedSessions.length === 0 ? (
                      <p className="px-2.5 py-6 text-center text-xs text-[var(--ink-muted)]">
                        Generated study kits appear here automatically so you can revisit them anytime.
                      </p>
                    ) : (
                      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
                        {savedSessions.map((session) => (
                          <li
                            key={session.id}
                            className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition-colors hover:bg-[var(--surface-subtle)]"
                          >
                            <button
                              type="button"
                              onClick={() => handleLoadSession(session)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="truncate text-xs font-semibold text-[var(--ink)]">
                                {session.kit.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                                {session.kit.subject} · {session.studyMode}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(session.id)}
                              aria-label={`Delete saved kit ${session.kit.title}`}
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Two-Zone Study Workbench */}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-6">
            {/* Left Zone: Capture Studio */}
            <div className="lg:sticky lg:top-[88px] lg:col-span-5">
              <InputPanel
                mode={mode}
                onModeChange={setMode}
                notes={notes}
                onNotesChange={setNotes}
                images={images}
                onImageAdded={(item) => {
                  setImages((prev) =>
                    prev.length >= MAX_IMAGES_COUNT ? prev : [...prev, item]
                  );
                }}
                onImageRemove={(id) => {
                  setImages((prev) => prev.filter((item) => item.id !== id));
                }}
                pdf={pdf}
                onPdfSelected={(payload) => {
                  setPdf(payload);
                }}
                onPdfClear={() => {
                  setPdf(null);
                }}
                loadedTextFileName={loadedTextFileName}
                onTextFileLoaded={(content, fileName) => {
                  setNotes(content);
                  setLoadedTextFileName(fileName);
                  setMode('text');
                }}
                onClearLoadedTextFile={() => {
                  setLoadedTextFileName(null);
                }}
                onClearAll={handleClearAll}
                onGenerate={handleGenerate}
                isLoading={isLoading}
                validationError={validationError}
                onValidationError={setValidationError}
                thinkingChoice={thinkingChoice}
                onThinkingChoiceChange={setThinkingChoice}
                onUnavailableSearchClick={() => showToast(SEARCH_UNAVAILABLE_TOAST)}
                flashcardCount={flashcardCount}
                onFlashcardCountChange={setFlashcardCount}
                quizCount={quizCount}
                onQuizCountChange={setQuizCount}
                textareaRef={textareaRef}
              />
            </div>

            {/* Right Zone: Living Study Kit Stage */}
            <section
              ref={resultsSectionRef}
              aria-label="Study kit results"
              className="studio-card flex min-h-[520px] scroll-mt-24 flex-col rounded-3xl lg:col-span-7 lg:min-h-[608px]"
            >
              {/* Header & Spring Tab Bar */}
              <div className="flex flex-col gap-3 border-b border-[var(--border)] px-4 pt-4 sm:px-6 sm:pt-5">
                {studyKit && !isLoading && (
                  <div className="flex flex-col gap-2.5 pb-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--accent-text)]">
                          {studyKit.subject} · {studyMode}
                          {studyKit.thinkingChoice ? ` · ${studyKit.thinkingChoice} thinking` : ''}
                          {studyKit.generationMeta?.durationMs
                            ? ` · ${Math.max(1, Math.round(studyKit.generationMeta.durationMs / 1000))}s`
                            : ''}
                          {studyKit.sources && studyKit.sources.length > 0
                            ? ` · ${studyKit.sources.length} web ${studyKit.sources.length === 1 ? 'source' : 'sources'}`
                            : ''}
                        </p>
                        <h2 className="mt-0.5 text-balance font-display text-lg font-bold leading-snug text-[var(--ink)] sm:text-xl">
                          {studyKit.title}
                        </h2>
                      </div>

                      <button
                        type="button"
                        onClick={handleDownloadMarkdown}
                        className="flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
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

                    {studyKit.generationMeta?.searchFallback &&
                      studyKit.generationMeta.searchNotice && (
                        <div className="flex items-start gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-3 py-2 text-xs text-[var(--ink)]">
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--amber)]"
                            aria-hidden="true"
                          />
                          <span>{studyKit.generationMeta.searchNotice}</span>
                        </div>
                      )}
                  </div>
                )}

                <div
                  role="tablist"
                  aria-label="Study kit views"
                  className="-mb-px flex items-center gap-1 overflow-x-auto pb-0.5 sm:gap-1.5"
                >
                  {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    const progress = getTabProgress(tab.id);
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        id={`results-tab-${tab.id}`}
                        aria-selected={isActive}
                        aria-controls={`results-panel-${tab.id}`}
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-xs font-semibold transition-colors duration-150 sm:px-3.5 sm:text-sm ${
                          isActive
                            ? 'text-[var(--ink)]'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                        <span>{tab.label}</span>
                        {progress && (
                          <span className="font-mono-nums ml-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                            {progress}
                          </span>
                        )}
                        {isActive && (
                          <motion.span
                            layoutId="results-tab-underline"
                            transition={{ type: 'spring', stiffness: 460, damping: 38 }}
                            className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-[var(--accent)]"
                            aria-hidden="true"
                          />
                        )}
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
                className="flex flex-1 flex-col p-4 sm:p-6"
              >
                {isLoading ? (
                  <ResultsSkeleton
                    activeTab={activeTab}
                    useWebSearch={useWebSearch}
                    thinkingChoice={thinkingChoice}
                    flashcardCount={flashcardCount}
                    quizCount={quizCount}
                    progress={generationProgress}
                    onCancel={handleCancelGenerate}
                  />
                ) : apiError ? (
                  <div
                    role="alert"
                    className="my-auto flex flex-col items-start gap-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] p-5"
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
                      className="flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Try Again</span>
                    </button>
                  </div>
                ) : !studyKit ? (
                  /* Interactive Visual Blueprint Empty State */
                  <div className="flex flex-1 flex-col justify-between gap-6">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[var(--ink)] sm:text-xl">
                        Four tools, generated in one pass
                      </h2>
                      <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                        Paste your notes or upload a PDF, .txt file, or photo on the left to build your personalized study kit.
                      </p>

                      <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        {/* Card 1: Summary */}
                        <button
                          type="button"
                          onClick={() => setActiveTab('summary')}
                          className={`flex flex-col rounded-2xl border p-4 text-left transition-all duration-150 ${
                            activeTab === 'summary'
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                              : 'border-[var(--border)] bg-[var(--canvas)]/75 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]'
                          }`}
                        >
                          <div className="mb-3 flex h-11 flex-col justify-center space-y-1.5" aria-hidden="true">
                            <div className="flex items-center gap-2">
                              <span className="h-1.5 w-4 rounded-full bg-[var(--accent)]" />
                              <span className="h-1.5 flex-1 rounded-full bg-[var(--surface-muted)]" />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="h-1.5 w-4 rounded-full bg-[var(--accent)]/60" />
                              <span className="h-1.5 w-4/5 rounded-full bg-[var(--surface-muted)]" />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="h-1.5 w-4 rounded-full bg-[var(--amber)]/70" />
                              <span className="h-1.5 w-2/3 rounded-full bg-[var(--surface-muted)]" />
                            </div>
                          </div>
                          <p className="font-display text-sm font-semibold text-[var(--ink)]">
                            Summary Sheet
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                            3–5 pinnable takeaways plus a searchable key terms glossary.
                          </p>
                        </button>

                        {/* Card 2: Flashcards */}
                        <button
                          type="button"
                          onClick={() => setActiveTab('flashcards')}
                          className={`flex flex-col rounded-2xl border p-4 text-left transition-all duration-150 ${
                            activeTab === 'flashcards'
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                              : 'border-[var(--border)] bg-[var(--canvas)]/75 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]'
                          }`}
                        >
                          <div className="relative mb-3 h-11" aria-hidden="true">
                            <div className="absolute inset-x-3 top-2 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] rotate-[2deg]" />
                            <div className="absolute inset-x-1 top-0 flex h-8 items-center justify-between rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5">
                              <span className="h-1.5 w-14 rounded-full bg-[var(--ink-muted)]/40" />
                              <span className="h-1.5 w-5 rounded-full bg-[var(--accent)]" />
                            </div>
                          </div>
                          <p className="font-display text-sm font-semibold text-[var(--ink)]">
                            {flashcardCount} Flip Flashcards
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                            Stacked 3D deck (5 to 30 cards) with hints, shuffle, keyboard controls, and mastery bar.
                          </p>
                        </button>

                        {/* Card 3: Quiz */}
                        <button
                          type="button"
                          onClick={() => setActiveTab('quiz')}
                          className={`flex flex-col rounded-2xl border p-4 text-left transition-all duration-150 ${
                            activeTab === 'quiz'
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                              : 'border-[var(--border)] bg-[var(--canvas)]/75 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]'
                          }`}
                        >
                          <div className="mb-3 flex h-11 flex-col justify-center space-y-1.5" aria-hidden="true">
                            <div className="grid grid-cols-5 gap-1">
                              <span className="h-1.5 rounded-full bg-[var(--success)]" />
                              <span className="h-1.5 rounded-full bg-[var(--success)]" />
                              <span className="h-1.5 rounded-full bg-[var(--accent)]" />
                              <span className="h-1.5 rounded-full bg-[var(--surface-muted)]" />
                              <span className="h-1.5 rounded-full bg-[var(--surface-muted)]" />
                            </div>
                            <div className="flex h-6 items-center gap-2 rounded-md border border-[var(--success-border)] bg-[var(--success-soft)] px-2">
                              <span className="h-2.5 w-2.5 rounded-full bg-[var(--success)]" />
                              <span className="h-1.5 w-20 rounded-full bg-[var(--success)]/60" />
                            </div>
                          </div>
                          <p className="font-display text-sm font-semibold text-[var(--ink)]">
                            Scored {quizCount}-Question Quiz
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                            5 to 20 MCQs with instant feedback, score ring review, and quiz-only regeneration.
                          </p>
                        </button>

                        {/* Card 4: Study Plan */}
                        <button
                          type="button"
                          onClick={() => setActiveTab('plan')}
                          className={`flex flex-col rounded-2xl border p-4 text-left transition-all duration-150 ${
                            activeTab === 'plan'
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                              : 'border-[var(--border)] bg-[var(--canvas)]/75 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]'
                          }`}
                        >
                          <div className="mb-3 flex h-11 items-center gap-2" aria-hidden="true">
                            <div className="flex flex-col items-center gap-1">
                              <span className="h-2.5 w-2.5 rounded-full bg-[var(--success)]" />
                              <span className="h-2.5 w-0.5 rounded-full bg-[var(--border-strong)]" />
                              <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
                            </div>
                            <div className="flex-1 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="h-1.5 w-24 rounded-full bg-[var(--surface-muted)]" />
                                <span className="h-1.5 w-8 rounded-full bg-[var(--border-strong)]" />
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="h-1.5 w-16 rounded-full bg-[var(--surface-muted)]" />
                                <span className="h-1.5 w-8 rounded-full bg-[var(--accent)]/60" />
                              </div>
                            </div>
                          </div>
                          <p className="font-display text-sm font-semibold text-[var(--ink)]">
                            3-Step Focus Plan
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                            Connected timeline with built-in countdown timers for every step.
                          </p>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                      <p className="text-xs text-[var(--ink-muted)]">
                        Zero accounts or databases. Kits stay saved in your browser.
                      </p>
                      <button
                        type="button"
                        onClick={openPhotoUploader}
                        className="text-xs font-semibold text-[var(--accent-text)] underline-offset-4 hover:underline"
                      >
                        Upload a PDF, .txt, or photo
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
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {activeTab === 'summary' && (
                        <SummaryView key={`sum-${kitVersion}`} kit={studyKit} />
                      )}
                      {activeTab === 'flashcards' && (
                        <FlashcardsView
                          key={`fc-${kitVersion}`}
                          cards={studyKit.flashcards}
                          knownIds={knownCardIds}
                          mathMode
                          onToggleKnown={(id) =>
                            setKnownCardIds((prev) =>
                              prev.includes(id)
                                ? prev.filter((item) => item !== id)
                                : [...prev, id]
                            )
                          }
                        />
                      )}
                      {activeTab === 'quiz' && (
                        <QuizView
                          key={`qz-${kitVersion}-${quizVersion}`}
                          questions={studyKit.quiz}
                          answers={quizAnswers}
                          mathMode
                          defaultQuizCount={studyKit.requestedQuizCount ?? quizCount}
                          isRegenerating={isRegeneratingQuiz}
                          regenError={quizRegenError}
                          onRegenerateQuiz={handleRegenerateQuiz}
                          onSelectAnswer={(qId, idx) =>
                            setQuizAnswers((prev) => ({ ...prev, [qId]: idx }))
                          }
                          onResetQuiz={() => setQuizAnswers({})}
                          onGoToFlashcards={() => setActiveTab('flashcards')}
                        />
                      )}
                      {activeTab === 'plan' && (
                        <StudyPlanView
                          key={`pl-${kitVersion}`}
                          steps={studyKit.studyPlan}
                          completedSteps={completedSteps}
                          mathMode
                          onToggleStep={(num) =>
                            setCompletedSteps((prev) =>
                              prev.includes(num)
                                ? prev.filter((item) => item !== num)
                                : [...prev, num]
                            )
                          }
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

        <footer className="border-t border-[var(--border)]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-[var(--ink-muted)] sm:px-6 lg:px-8">
            <span className="font-medium text-[var(--ink-secondary)]">
              Deckio
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <span>4 studio themes</span>
              <span aria-hidden="true">·</span>
              <span>Instant study kits</span>
              <span aria-hidden="true">·</span>
              <span>Zero sign-in required</span>
            </span>
          </div>
        </footer>
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="studio-float fixed left-1/2 top-20 z-50 flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 py-3 text-xs font-medium text-[var(--ink)] shadow-[var(--shadow-float)] sm:w-auto sm:max-w-lg sm:text-sm"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Globe className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                <span className="leading-snug sm:whitespace-nowrap">{toastMessage}</span>
              </span>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                aria-label="Dismiss notification"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
