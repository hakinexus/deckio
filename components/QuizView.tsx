'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import type { QuizCount, QuizQuestion } from '@/lib/study-types';
import { QUIZ_COUNTS, calculateQuizScore } from '@/lib/study-utils';
import MathText from '@/components/MathText';

interface QuizViewProps {
  questions: QuizQuestion[];
  answers: Record<string, number>;
  onSelectAnswer: (questionId: string, optionIndex: number) => void;
  onResetQuiz: () => void;
  onGoToFlashcards: () => void;
  mathMode?: boolean;
  defaultQuizCount?: QuizCount;
  isRegenerating?: boolean;
  regenError?: string | null;
  onRegenerateQuiz?: (count: QuizCount) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export default function QuizView({
  questions,
  answers,
  onSelectAnswer,
  onResetQuiz,
  onGoToFlashcards,
  mathMode = false,
  defaultQuizCount,
  isRegenerating = false,
  regenError = null,
  onRegenerateQuiz,
}: QuizViewProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);
  const [selectedCount, setSelectedCount] = useState<QuizCount>(() => {
    if (defaultQuizCount && QUIZ_COUNTS.includes(defaultQuizCount)) {
      return defaultQuizCount;
    }
    const matching = QUIZ_COUNTS.find((count) => count === questions.length);
    return matching ?? 5;
  });

  const score = calculateQuizScore(questions, answers);
  const currentQuestion = questions[currentIdx];
  const segmentGridClass =
    questions.length <= 5
      ? 'grid-cols-5 gap-2'
      : questions.length === 15
      ? 'grid-cols-5 gap-1.5 sm:grid-cols-[repeat(15,minmax(0,1fr))]'
      : 'grid-cols-10 gap-1.5';

  function handleRetake() {
    onResetQuiz();
    setCurrentIdx(0);
    setShowResults(false);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (showResults || !currentQuestion || isRegenerating) return;
    const hasAnswered = typeof answers[currentQuestion.id] === 'number';
    if (!hasAnswered && ['1', '2', '3', '4'].includes(event.key)) {
      const idx = Number(event.key) - 1;
      if (idx >= 0 && idx < 4) {
        event.preventDefault();
        onSelectAnswer(currentQuestion.id, idx);
      }
    } else if (hasAnswered && event.key === 'Enter') {
      event.preventDefault();
      if (currentIdx === questions.length - 1) {
        setShowResults(true);
      } else {
        setCurrentIdx((prev) => prev + 1);
      }
    }
  }

  const renderRegenBar = (compact?: boolean) => {
    if (!onRegenerateQuiz) return null;
    return (
      <div
        className={`flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85 ${
          compact ? 'p-3' : 'p-4'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--ink)]">
              Regenerate Quiz Only
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
              Writes fresh questions without changing your summary, flashcards, or study plan.
            </p>
          </div>
          {compact && (
            <button
              type="button"
              onClick={() => setRegenOpen(false)}
              aria-label="Close regenerate quiz options"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="radiogroup"
            aria-label="Number of quiz questions to generate"
            className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-1"
          >
            {QUIZ_COUNTS.map((count) => {
              const active = selectedCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isRegenerating}
                  onClick={() => setSelectedCount(count)}
                  className={`font-mono-nums min-h-[32px] min-w-[38px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--ink)] ring-1 ring-[var(--accent)]/40'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {count}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isRegenerating}
            onClick={() => onRegenerateQuiz(selectedCount)}
            className="flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isRegenerating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Building {selectedCount} Qs...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Build {selectedCount}-Q Quiz</span>
              </>
            )}
          </button>
        </div>

        {regenError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--ink)]"
          >
            <AlertCircle
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--danger)]"
              aria-hidden="true"
            />
            <span>{regenError}</span>
          </div>
        )}
      </div>
    );
  };

  if (showResults) {
    const circumference = 2 * Math.PI * 40;
    const offset = circumference - (score.percentage / 100) * circumference;
    const ringColor =
      score.percentage >= 80
        ? 'var(--success)'
        : score.percentage >= 60
        ? 'var(--accent)'
        : 'var(--amber)';

    const feedbackLine =
      score.percentage === 100
        ? 'Perfect score. You have this material locked down.'
        : score.percentage >= 80
        ? 'Strong mastery. Review the missed item once and you are ready.'
        : score.percentage >= 60
        ? 'Solid progress. Run the flashcards once to sharpen the tricky parts.'
        : 'Good baseline pass. Re-read the summary and flashcards, then retake.';

    return (
      <div className="flex flex-col gap-5">
        {/* Mastery Score Card with Animated Ring */}
        <div className="flex flex-col items-start gap-5 rounded-2xl border border-[var(--border)] bg-[var(--canvas)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5">
            <div className="relative h-24 w-24 shrink-0">
              <svg width="96" height="96" viewBox="0 0 96 96" className="-rotate-90">
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke="var(--surface-muted)"
                  strokeWidth="8"
                />
                <motion.circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: offset }}
                  transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono-nums text-xl font-bold text-[var(--ink)]">
                  {score.percentage}%
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[var(--accent-text)]">Quiz Complete</p>
              <h3 className="mt-0.5 font-display text-2xl font-bold text-[var(--ink)] font-mono-nums">
                {score.correct} / {score.total} correct
              </h3>
              <p className="mt-1 max-w-sm text-sm text-[var(--ink-secondary)]">
                {feedbackLine}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRetake}
              className="flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retake Quiz</span>
            </button>
            <button
              type="button"
              onClick={onGoToFlashcards}
              className="flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <span>Review Cards</span>
            </button>
          </div>
        </div>

        {renderRegenBar(false)}

        {/* Review Breakdown */}
        <ol className="flex flex-col gap-3">
          {questions.map((q, idx) => {
            const picked = answers[q.id];
            const isCorrect = picked === q.correctIndex;
            return (
              <li
                key={q.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/70 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 flex-1 text-sm font-semibold text-[var(--ink)]">
                    <span className="font-mono-nums mr-2 text-[var(--ink-muted)]">
                      {idx + 1}.
                    </span>
                    <MathText text={q.question} enabled={mathMode} />
                  </p>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold ${
                      isCorrect ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                    }`}
                  >
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Missed</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-2 space-y-1 text-xs text-[var(--ink-secondary)]">
                  {!isCorrect && typeof picked === 'number' && (
                    <p>
                      Your answer:{' '}
                      <span className="font-semibold text-[var(--danger)]">
                        <MathText text={q.options[picked]} enabled={mathMode} />
                      </span>
                    </p>
                  )}
                  <p>
                    Correct answer:{' '}
                    <span className="font-semibold text-[var(--success)]">
                      <MathText text={q.options[q.correctIndex]} enabled={mathMode} />
                    </span>
                  </p>
                  <p className="pt-0.5 leading-relaxed text-[var(--ink-muted)]">
                    <MathText text={q.explanation} enabled={mathMode} />
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  if (!currentQuestion) return null;

  const pickedOption = answers[currentQuestion.id];
  const hasAnswered = typeof pickedOption === 'number';
  const isCorrect = hasAnswered && pickedOption === currentQuestion.correctIndex;
  const isLastQuestion = currentIdx === questions.length - 1;

  return (
    <div className="flex flex-col gap-5" onKeyDown={handleKeyDown}>
      {/* Segmented Per-Question Tracker + Regenerate Quiz Only Trigger */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-nums font-semibold text-[var(--ink)]">
              Question {currentIdx + 1} of {questions.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">
              Score: {score.correct} / {score.answered}
            </span>
          </div>

          {onRegenerateQuiz && (
            <button
              type="button"
              disabled={isRegenerating}
              onClick={() => setRegenOpen((prev) => !prev)}
              aria-expanded={regenOpen}
              className="flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)]/60 hover:text-[var(--ink)] disabled:opacity-60"
            >
              {isRegenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isRegenerating ? 'Regenerating...' : 'Regenerate Quiz'}</span>
            </button>
          )}
        </div>

        {(regenOpen || regenError || isRegenerating) && renderRegenBar(true)}

        <div
          className={`grid ${segmentGridClass}`}
          role="group"
          aria-label="Quiz progress"
        >
          {questions.map((q, idx) => {
            const ans = answers[q.id];
            const answered = typeof ans === 'number';
            const right = answered && ans === q.correctIndex;
            const active = idx === currentIdx;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                aria-label={`Jump to question ${idx + 1}${answered ? (right ? ' (correct)' : ' (missed)') : ''}`}
                aria-current={active ? 'true' : undefined}
                className={`h-2.5 rounded-full transition-colors duration-200 ${
                  answered
                    ? right
                      ? 'bg-[var(--success)]'
                      : 'bg-[var(--danger)]'
                    : active
                    ? 'bg-[var(--accent)]'
                    : 'bg-[var(--surface-muted)] hover:bg-[var(--border-strong)]'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Question Prompt */}
      <h3 className="font-display text-lg font-semibold leading-snug text-[var(--ink)] sm:text-[21px]">
        <MathText text={currentQuestion.question} enabled={mathMode} />
      </h3>

      {/* Option Cards */}
      <div className="grid gap-2.5" role="group" aria-label="Answer options">
        {currentQuestion.options.map((option, optIdx) => {
          const isPicked = pickedOption === optIdx;
          const isRightAnswer = optIdx === currentQuestion.correctIndex;

          let optionStyle =
            'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50 active:scale-[0.992]';
          if (hasAnswered) {
            if (isRightAnswer) {
              optionStyle =
                'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--ink)]';
            } else if (isPicked && !isRightAnswer) {
              optionStyle =
                'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--ink)]';
            } else {
              optionStyle =
                'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] opacity-70';
            }
          }

          return (
            <button
              key={optIdx}
              type="button"
              disabled={hasAnswered || isRegenerating}
              onClick={() => onSelectAnswer(currentQuestion.id, optIdx)}
              className={`flex min-h-[54px] w-full items-center gap-3.5 rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-all duration-150 disabled:cursor-default ${optionStyle}`}
            >
              <span
                className={`font-mono-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-semibold ${
                  hasAnswered && isRightAnswer
                    ? 'bg-[var(--success)] text-white'
                    : hasAnswered && isPicked && !isRightAnswer
                    ? 'bg-[var(--danger)] text-white'
                    : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                }`}
              >
                {OPTION_LETTERS[optIdx]}
              </span>
              <span className="min-w-0 flex-1 leading-snug">
                <MathText text={option} enabled={mathMode} />
              </span>
              {hasAnswered && isRightAnswer && (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--success)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Correct</span>
                </span>
              )}
              {hasAnswered && isPicked && !isRightAnswer && (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--danger)]">
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Missed</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Instant Feedback */}
      {hasAnswered ? (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            isCorrect
              ? 'border-[var(--success-border)] bg-[var(--success-soft)]'
              : 'border-[var(--danger-border)] bg-[var(--danger-soft)]'
          }`}
        >
          <div className="min-w-0 space-y-1">
            <p
              className={`flex items-center gap-1.5 text-sm font-semibold ${
                isCorrect ? 'text-[var(--success)]' : 'text-[var(--danger)]'
              }`}
            >
              {isCorrect ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Correct</span>
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Not quite — answer is {OPTION_LETTERS[currentQuestion.correctIndex]}
                  </span>
                </>
              )}
            </p>
            <p className="text-sm leading-relaxed text-[var(--ink)]">
              <MathText text={currentQuestion.explanation} enabled={mathMode} />
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isLastQuestion) {
                setShowResults(true);
              } else {
                setCurrentIdx((prev) => prev + 1);
              }
            }}
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <span>{isLastQuestion ? 'See Final Score' : 'Next Question'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </motion.div>
      ) : (
        <p className="text-[11px] text-[var(--ink-muted)]">
          Tip: Press keys 1–4 to pick an answer, then Enter to continue.
        </p>
      )}
    </div>
  );
}
