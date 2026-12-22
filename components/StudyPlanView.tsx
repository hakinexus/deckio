'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { StudyPlanStep } from '@/lib/study-types';
import { formatCountdown } from '@/lib/study-utils';
import MathText from '@/components/MathText';

interface StudyPlanViewProps {
  steps: StudyPlanStep[];
  completedSteps: number[];
  onToggleStep: (stepNumber: number) => void;
  onResetPlan: () => void;
  mathMode?: boolean;
}

export default function StudyPlanView({
  steps,
  completedSteps,
  onToggleStep,
  onResetPlan,
  mathMode = false,
}: StudyPlanViewProps) {
  const [activeTimerStep, setActiveTimerStep] = useState<number | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [secondsLeftByStep, setSecondsLeftByStep] = useState<Record<number, number>>(() => {
    const initial: Record<number, number> = {};
    for (const s of steps) {
      initial[s.stepNumber] = s.durationMinutes * 60;
    }
    return initial;
  });

  useEffect(() => {
    if (!isRunning || activeTimerStep === null) return;
    const interval = window.setInterval(() => {
      setSecondsLeftByStep((prev) => {
        const current = prev[activeTimerStep] ?? 0;
        if (current <= 1) {
          setIsRunning(false);
          return { ...prev, [activeTimerStep]: 0 };
        }
        return { ...prev, [activeTimerStep]: current - 1 };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning, activeTimerStep]);

  function handleToggleTimer(step: StudyPlanStep) {
    if (activeTimerStep === step.stepNumber && isRunning) {
      setIsRunning(false);
      return;
    }
    setActiveTimerStep(step.stepNumber);
    setSecondsLeftByStep((prev) => ({
      ...prev,
      [step.stepNumber]:
        (prev[step.stepNumber] ?? step.durationMinutes * 60) > 0
          ? prev[step.stepNumber] ?? step.durationMinutes * 60
          : step.durationMinutes * 60,
    }));
    setIsRunning(true);
  }

  function handleResetTimer(step: StudyPlanStep) {
    if (activeTimerStep === step.stepNumber) {
      setIsRunning(false);
    }
    setSecondsLeftByStep((prev) => ({
      ...prev,
      [step.stepNumber]: step.durationMinutes * 60,
    }));
  }

  const totalMinutes = steps.reduce((sum, step) => sum + step.durationMinutes, 0);
  const doneCount = completedSteps.length;
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
            3-Step Focus Plan
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1 font-mono-nums">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {totalMinutes} min total
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">
              {doneCount}/{steps.length} complete ({pct}%)
            </span>
          </p>
        </div>

        {doneCount > 0 && (
          <button
            type="button"
            onClick={onResetPlan}
            className="flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Plan</span>
          </button>
        )}
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
        <div
          className="h-full rounded-full bg-[var(--success)] transition-all duration-300 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Connected Timeline Steps */}
      <ol className="relative flex flex-col gap-3.5">
        {steps.map((step, idx) => {
          const isDone = completedSteps.includes(step.stepNumber);
          const secondsLeft =
            secondsLeftByStep[step.stepNumber] ?? step.durationMinutes * 60;
          const timerActive = activeTimerStep === step.stepNumber && isRunning;
          const isTimerModified = secondsLeft !== step.durationMinutes * 60;

          return (
            <li key={step.stepNumber} className="relative flex gap-3.5">
              {/* Vertical connector line */}
              {idx < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[15px] top-9 h-[calc(100%-8px)] w-[2px] rounded-full ${
                    isDone ? 'bg-[var(--success)]/50' : 'bg-[var(--border)]'
                  }`}
                />
              )}

              {/* Step Node */}
              <button
                type="button"
                onClick={() => onToggleStep(step.stepNumber)}
                aria-pressed={isDone}
                aria-label={
                  isDone
                    ? `Mark step ${step.stepNumber} incomplete`
                    : `Mark step ${step.stepNumber} complete`
                }
                className={`relative z-10 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-all duration-150 ${
                  isDone
                    ? 'border-[var(--success)] bg-[var(--success)] text-white'
                    : 'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--accent)]'
                }`}
              >
                {isDone ? (
                  <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
                ) : (
                  <span className="font-mono-nums">{step.stepNumber}</span>
                )}
              </button>

              {/* Step Card */}
              <div
                className={`flex-1 rounded-2xl border p-4 transition-colors duration-150 ${
                  isDone
                    ? 'border-[var(--success-border)] bg-[var(--success-soft)]/50'
                    : timerActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45'
                    : 'border-[var(--border)] bg-[var(--canvas)]/75'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleStep(step.stepNumber)}
                    className={`text-left font-display text-[15.5px] font-semibold transition-colors ${
                      isDone ? 'text-[var(--ink-muted)] line-through' : 'text-[var(--ink)]'
                    }`}
                  >
                    <MathText text={step.title} enabled={mathMode} />
                  </button>

                  {/* Built-in Step Focus Timer */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono-nums text-xs font-semibold text-[var(--ink-secondary)]">
                      {formatCountdown(secondsLeft)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleTimer(step)}
                      aria-label={
                        timerActive
                          ? `Pause timer for step ${step.stepNumber}`
                          : `Start timer for step ${step.stepNumber}`
                      }
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                        timerActive
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {timerActive ? (
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5 translate-x-[0.5px]" aria-hidden="true" />
                      )}
                    </button>
                    {isTimerModified && (
                      <button
                        type="button"
                        onClick={() => handleResetTimer(step)}
                        aria-label={`Reset timer for step ${step.stepNumber}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <p
                  className={`mt-1.5 text-sm leading-relaxed ${
                    isDone ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  <MathText text={step.action} enabled={mathMode} />
                </p>

                <p className="mt-2 text-xs font-medium text-[var(--accent-text)]">
                  Goal: <MathText text={step.focusGoal} enabled={mathMode} />
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {doneCount === steps.length && steps.length > 0 && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] px-4 py-3.5 text-sm font-semibold text-[var(--success)]"
        >
          <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Study plan finished. Take a 5-minute break before reviewing again.</span>
        </div>
      )}
    </div>
  );
}
