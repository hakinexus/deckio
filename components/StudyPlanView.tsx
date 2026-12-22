'use client';

import { Check, Clock, RotateCcw } from 'lucide-react';
import type { StudyPlanStep } from '@/lib/study-types';

interface StudyPlanViewProps {
  steps: StudyPlanStep[];
  completedSteps: number[];
  onToggleStep: (stepNumber: number) => void;
  onResetPlan: () => void;
}

export default function StudyPlanView({
  steps,
  completedSteps,
  onToggleStep,
  onResetPlan,
}: StudyPlanViewProps) {
  const totalMinutes = steps.reduce((sum, step) => sum + step.durationMinutes, 0);
  const doneCount = completedSteps.length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
            3-Step Study Plan
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1 font-mono-nums">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {totalMinutes} min total
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">
              {doneCount} of {steps.length} completed
            </span>
          </p>
        </div>

        {doneCount > 0 && (
          <button
            type="button"
            onClick={onResetPlan}
            className="flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Progress Track */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
        <div
          className="h-full rounded-full bg-[var(--success)] transition-all duration-300 ease-out"
          style={{ width: `${steps.length ? Math.round((doneCount / steps.length) * 100) : 0}%` }}
        />
      </div>

      {/* Steps */}
      <ol className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {steps.map((step) => {
          const isDone = completedSteps.includes(step.stepNumber);
          return (
            <li key={step.stepNumber} className="py-4">
              <label className="group flex cursor-pointer items-start gap-4">
                <input
                  type="checkbox"
                  checked={isDone}
                  onChange={() => onToggleStep(step.stepNumber)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)] ${
                    isDone
                      ? 'border-[var(--success)] bg-[var(--success)] text-white'
                      : 'border-[var(--border-strong)] bg-[var(--canvas)] group-hover:border-[var(--accent)]'
                  }`}
                >
                  {isDone && <Check className="h-4 w-4" strokeWidth={2.5} />}
                </span>

                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span
                      className={`font-display text-base font-semibold transition-colors ${
                        isDone ? 'text-[var(--ink-muted)] line-through' : 'text-[var(--ink)]'
                      }`}
                    >
                      Step {step.stepNumber}: {step.title}
                    </span>
                    <span className="font-mono-nums text-xs text-[var(--ink-muted)]">
                      {step.durationMinutes} min
                    </span>
                  </div>
                  <p
                    className={`text-sm leading-relaxed ${
                      isDone ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {step.action}
                  </p>
                  <p className="pt-0.5 text-xs text-[var(--accent-text)]">
                    Goal: {step.focusGoal}
                  </p>
                </div>
              </label>
            </li>
          );
        })}
      </ol>

      {doneCount === steps.length && steps.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)] px-4 py-3 text-sm font-medium text-[var(--success)]"
        >
          All 3 study steps complete. Take a short break and let it sink in.
        </div>
      )}
    </div>
  );
}
