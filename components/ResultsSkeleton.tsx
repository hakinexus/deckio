'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import type { StudyTab } from '@/lib/study-types';

interface ResultsSkeletonProps {
  activeTab: StudyTab;
  useWebSearch?: boolean;
}

export default function ResultsSkeleton({ activeTab, useWebSearch = false }: ResultsSkeletonProps) {
  const pipelineSteps = [
    'Reading and cleaning your notes',
    useWebSearch
      ? 'Searching live web sources for facts'
      : 'Distilling key takeaways and terms',
    'Writing 5 flashcards and quiz questions',
    'Structuring your 3-step study plan',
  ];

  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev < pipelineSteps.length - 1 ? prev + 1 : prev));
    }, 2400);
    return () => window.clearInterval(timer);
  }, [pipelineSteps.length]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Generating your study kit"
      className="flex flex-col gap-6 py-2"
    >
      {/* Clean Pipeline Stepper */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--canvas)] p-4">
        <div className="grid gap-2.5 sm:grid-cols-2">
          {pipelineSteps.map((label, idx) => {
            const done = idx < stepIdx;
            const current = idx === stepIdx;
            return (
              <div
                key={label}
                className={`flex items-center gap-2.5 text-xs transition-colors ${
                  done
                    ? 'text-[var(--success)]'
                    : current
                    ? 'font-semibold text-[var(--ink)]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    done
                      ? 'border-[var(--success-border)] bg-[var(--success-soft)]'
                      : current
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                  aria-hidden="true"
                >
                  {done ? (
                    <Check className="h-3 w-3" strokeWidth={2.5} />
                  ) : current ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
                  )}
                </span>
                <span>{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tab-matched Skeleton */}
      {activeTab === 'flashcards' ? (
        <div className="flex flex-col gap-4">
          <div className="study-skeleton h-[272px] w-full rounded-3xl" />
          <div className="flex items-center justify-between gap-3">
            <div className="study-skeleton h-11 w-28 rounded-xl" />
            <div className="study-skeleton h-11 w-32 rounded-xl" />
          </div>
        </div>
      ) : activeTab === 'quiz' ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-5 gap-2">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="study-skeleton h-2 rounded-full" />
            ))}
          </div>
          <div className="study-skeleton h-7 w-4/5 rounded-lg" />
          <div className="grid gap-2.5 pt-1">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="study-skeleton h-14 w-full rounded-2xl" />
            ))}
          </div>
        </div>
      ) : activeTab === 'plan' ? (
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex items-start gap-4 border-b border-[var(--border)] pb-4 last:border-b-0"
            >
              <div className="study-skeleton h-8 w-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="study-skeleton h-5 w-48 rounded-md" />
                <div className="study-skeleton h-4 w-full rounded-md" />
                <div className="study-skeleton h-4 w-2/3 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="flex items-start gap-3.5 rounded-2xl border border-[var(--border)] p-4"
            >
              <div className="study-skeleton h-6 w-7 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2">
                <div className="study-skeleton h-4 w-full rounded" />
                <div className="study-skeleton h-4 w-4/5 rounded" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
