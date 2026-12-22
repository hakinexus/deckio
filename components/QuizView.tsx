'use client';

import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { QuizQuestion } from '@/lib/study-types';
import { calculateQuizScore } from '@/lib/study-utils';

interface QuizViewProps {
  questions: QuizQuestion[];
  answers: Record<string, number>;
  onSelectAnswer: (questionId: string, optionIndex: number) => void;
  onResetQuiz: () => void;
  onGoToFlashcards: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export default function QuizView({
  questions,
  answers,
  onSelectAnswer,
  onResetQuiz,
  onGoToFlashcards,
}: QuizViewProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showResults, setShowResults] = useState(false);

  const score = calculateQuizScore(questions, answers);
  const currentQuestion = questions[currentIdx];

  function handleRetake() {
    onResetQuiz();
    setCurrentIdx(0);
    setShowResults(false);
  }

  if (showResults) {
    const feedbackLine =
      score.percentage === 100
        ? 'Perfect score. You have these concepts locked in.'
        : score.percentage >= 80
        ? 'Strong work. Review the missed question once and you are test-ready.'
        : score.percentage >= 60
        ? 'Solid progress. Flip through the flashcards to sharpen the tricky parts.'
        : 'Good first pass. Re-read the summary and flashcards, then retake the quiz.';

    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--ink-muted)]">Quiz Complete</p>
            <h3 className="mt-1 font-display text-3xl font-bold text-[var(--ink)] font-mono-nums">
              {score.correct} / {score.total}{' '}
              <span className="text-lg font-medium text-[var(--accent-text)]">
                ({score.percentage}%)
              </span>
            </h3>
            <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">{feedbackLine}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 pt-2 sm:pt-0">
            <button
              type="button"
              onClick={handleRetake}
              className="flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retake Quiz</span>
            </button>
            <button
              type="button"
              onClick={onGoToFlashcards}
              className="flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-4 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
            >
              <span>Review Flashcards</span>
            </button>
          </div>
        </div>

        {/* Review list */}
        <ol className="divide-y divide-[var(--border)]">
          {questions.map((q, idx) => {
            const picked = answers[q.id];
            const isCorrect = picked === q.correctIndex;
            return (
              <li key={q.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-[var(--ink)]">
                    <span className="font-mono-nums mr-2 text-[var(--ink-muted)]">
                      {idx + 1}.
                    </span>
                    {q.question}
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
                      Your answer: <span className="font-medium text-[var(--danger)]">{q.options[picked]}</span>
                    </p>
                  )}
                  <p>
                    Correct answer:{' '}
                    <span className="font-medium text-[var(--success)]">
                      {q.options[q.correctIndex]}
                    </span>
                  </p>
                  <p className="pt-0.5 leading-relaxed text-[var(--ink-muted)]">
                    {q.explanation}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  if (!currentQuestion) {
    return null;
  }

  const pickedOption = answers[currentQuestion.id];
  const hasAnswered = typeof pickedOption === 'number';
  const isCorrect = hasAnswered && pickedOption === currentQuestion.correctIndex;
  const isLastQuestion = currentIdx === questions.length - 1;
  const progressPercent = Math.round(((currentIdx + (hasAnswered ? 1 : 0)) / questions.length) * 100);

  return (
    <div className="flex flex-col gap-5">
      {/* Progress Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <span className="font-mono-nums font-semibold text-[var(--ink)]">
            Question {currentIdx + 1} of {questions.length}
          </span>
          <span className="font-mono-nums">
            Score: {score.correct} / {score.answered} answered
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all duration-300 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Question */}
      <h3 className="font-display text-lg font-semibold leading-snug text-[var(--ink)] sm:text-[19px]">
        {currentQuestion.question}
      </h3>

      {/* Options */}
      <div className="grid gap-2.5" role="group" aria-label="Answer options">
        {currentQuestion.options.map((option, optIdx) => {
          const isPicked = pickedOption === optIdx;
          const isRightAnswer = optIdx === currentQuestion.correctIndex;

          let optionStyle =
            'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50';
          if (hasAnswered) {
            if (isRightAnswer) {
              optionStyle =
                'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--ink)]';
            } else if (isPicked && !isRightAnswer) {
              optionStyle =
                'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--ink)]';
            } else {
              optionStyle =
                'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)] opacity-75';
            }
          }

          return (
            <button
              key={optIdx}
              type="button"
              disabled={hasAnswered}
              onClick={() => onSelectAnswer(currentQuestion.id, optIdx)}
              className={`flex min-h-[50px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors duration-150 disabled:cursor-default ${optionStyle}`}
            >
              <span
                className={`font-mono-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${
                  hasAnswered && isRightAnswer
                    ? 'bg-[var(--success)] text-white'
                    : hasAnswered && isPicked && !isRightAnswer
                    ? 'bg-[var(--danger)] text-white'
                    : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                }`}
              >
                {OPTION_LETTERS[optIdx]}
              </span>
              <span className="flex-1 leading-snug">{option}</span>
              {hasAnswered && isRightAnswer && (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--success)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Correct</span>
                </span>
              )}
              {hasAnswered && isPicked && !isRightAnswer && (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--danger)]">
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Incorrect</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Instant Feedback & Explanation */}
      {hasAnswered && (
        <div
          role="status"
          aria-live="polite"
          className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            isCorrect
              ? 'border-[var(--success-border)] bg-[var(--success-soft)]'
              : 'border-[var(--danger-border)] bg-[var(--danger-soft)]'
          }`}
        >
          <div className="space-y-1">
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
                  <span>Not quite — correct answer is {OPTION_LETTERS[currentQuestion.correctIndex]}</span>
                </>
              )}
            </p>
            <p className="text-sm leading-relaxed text-[var(--ink)]">
              {currentQuestion.explanation}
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
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <span>{isLastQuestion ? 'See Final Score' : 'Next Question'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
