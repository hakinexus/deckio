'use client';

import type { StudyTab } from '@/lib/study-types';

interface ResultsSkeletonProps {
  activeTab: StudyTab;
}

export default function ResultsSkeleton({ activeTab }: ResultsSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Generating your study kit"
      className="flex flex-col gap-5 py-2"
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-[var(--ink-secondary)]">
          Reading your notes and crafting summary, flashcards, quiz, and study plan…
        </p>
      </div>

      {activeTab === 'flashcards' ? (
        <div className="flex flex-col gap-4">
          <div className="study-skeleton h-[250px] w-full rounded-2xl" />
          <div className="flex items-center justify-between gap-3">
            <div className="study-skeleton h-10 w-24 rounded-lg" />
            <div className="study-skeleton h-5 w-16 rounded-md" />
            <div className="study-skeleton h-10 w-24 rounded-lg" />
          </div>
        </div>
      ) : activeTab === 'quiz' ? (
        <div className="flex flex-col gap-4">
          <div className="study-skeleton h-2 w-full rounded-full" />
          <div className="study-skeleton h-7 w-4/5 rounded-lg" />
          <div className="grid gap-2.5 pt-2">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="study-skeleton h-12 w-full rounded-xl" />
            ))}
          </div>
        </div>
      ) : activeTab === 'plan' ? (
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex flex-col gap-2.5 border-b border-[var(--border)] pb-4 last:border-b-0"
            >
              <div className="study-skeleton h-5 w-48 rounded-md" />
              <div className="study-skeleton h-4 w-full rounded-md" />
              <div className="study-skeleton h-4 w-3/4 rounded-md" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="space-y-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="flex items-start gap-3">
                <div className="study-skeleton mt-1 h-4 w-5 shrink-0 rounded" />
                <div className="flex-1 space-y-2">
                  <div className="study-skeleton h-4 w-full rounded" />
                  <div className="study-skeleton h-4 w-5/6 rounded" />
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-[var(--border)] pt-4">
            <div className="study-skeleton mb-3 h-4 w-28 rounded" />
            <div className="grid gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="space-y-1.5">
                  <div className="study-skeleton h-4 w-24 rounded" />
                  <div className="study-skeleton h-3.5 w-full rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
