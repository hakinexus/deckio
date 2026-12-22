'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Loader2, X } from 'lucide-react';
import type {
  GenerationProgressEvent,
  GenerationStage,
  StudyTab,
  ThinkingChoice,
} from '@/lib/study-types';
import { formatCountdown } from '@/lib/study-utils';

interface ResultsSkeletonProps {
  activeTab: StudyTab;
  useWebSearch?: boolean;
  thinkingChoice: ThinkingChoice;
  flashcardCount?: number;
  quizCount?: number;
  progress: GenerationProgressEvent | null;
  onCancel?: () => void;
}

type RowStatus = 'pending' | 'active' | 'done' | 'skipped';

const STAGE_RANK: Record<GenerationStage, number> = {
  preparing: 0,
  searching: 1,
  thinking: 2,
  writing_summary: 3,
  writing_terms: 4,
  writing_flashcards: 5,
  writing_quiz: 6,
  writing_plan: 7,
  validating: 8,
};

function getThinkingBadge(choice: ThinkingChoice): string {
  if (choice === 'high') return 'High (xhigh)';
  if (choice === 'low') return 'Low (medium)';
  return 'Medium (high)';
}

export default function ResultsSkeleton({
  activeTab,
  useWebSearch = false,
  thinkingChoice,
  flashcardCount = 5,
  quizCount = 5,
  progress,
  onCancel,
}: ResultsSkeletonProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const currentStage: GenerationStage = progress?.stage ?? 'preparing';
  const rank = STAGE_RANK[currentStage];
  const counts = progress?.counts;
  const searchFallback = Boolean(progress?.searchFallback);
  const searchQueriesUsed = progress?.searchQueriesUsed ?? 0;

  const summaryTotal = (counts?.summary ?? 0) + (counts?.keyTerms ?? 0);

  const rows: Array<{
    id: string;
    label: string;
    meta?: string;
    status: RowStatus;
  }> = [
    {
      id: 'preparing',
      label: 'Preparing your notes',
      status: rank > 0 ? 'done' : 'active',
    },
    ...(useWebSearch
      ? [
          {
            id: 'searching',
            label: 'Live web search (max 1)',
            meta: searchFallback
              ? 'Quota hit · notes only'
              : searchQueriesUsed > 0
              ? `${searchQueriesUsed} query`
              : rank > 1
              ? 'Not needed'
              : 'Max 1',
            status: (searchFallback
              ? 'skipped'
              : currentStage === 'searching'
              ? 'active'
              : rank > 1
              ? 'done'
              : 'pending') as RowStatus,
          },
        ]
      : []),
    {
      id: 'thinking',
      label: 'Gemini reasoning',
      meta: getThinkingBadge(thinkingChoice),
      status: currentStage === 'thinking' ? 'active' : rank > 2 ? 'done' : 'pending',
    },
    {
      id: 'summary',
      label: 'Summary & key terms',
      meta:
        summaryTotal > 0
          ? `${counts?.summary ?? 0}/5 · ${counts?.keyTerms ?? 0} terms`
          : undefined,
      status:
        currentStage === 'writing_summary' || currentStage === 'writing_terms'
          ? 'active'
          : rank > 4
          ? 'done'
          : 'pending',
    },
    {
      id: 'flashcards',
      label: `${flashcardCount} flashcards`,
      meta:
        counts && counts.flashcards > 0
          ? `${counts.flashcards}/${flashcardCount}`
          : undefined,
      status: currentStage === 'writing_flashcards' ? 'active' : rank > 5 ? 'done' : 'pending',
    },
    {
      id: 'quiz',
      label: `${quizCount} quiz questions`,
      meta:
        counts && counts.quiz > 0 ? `${counts.quiz}/${quizCount}` : undefined,
      status: currentStage === 'writing_quiz' ? 'active' : rank > 6 ? 'done' : 'pending',
    },
    {
      id: 'plan',
      label: '3-step study plan',
      meta: counts && counts.studyPlan > 0 ? `${counts.studyPlan}/3` : undefined,
      status:
        currentStage === 'writing_plan' || currentStage === 'validating'
          ? 'active'
          : 'pending',
    },
  ];

  const activeHeadline = progress?.label ?? 'Reading and validating your notes';
  const activeHint =
    currentStage === 'thinking'
      ? 'Organizing key concepts before writing your study kit. Deep thinking can take 30–90 seconds.'
      : progress?.detail ?? 'Streaming live progress directly from the server.';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Generating your study kit"
      className="flex flex-col gap-5 py-1"
    >
      {/* Honest Live Stream Progress Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--canvas)] p-4">
        <div className="flex flex-col gap-2.5 border-b border-[var(--border)] pb-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <Loader2
                className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent-text)]"
                aria-hidden="true"
              />
              <p className="font-display text-sm font-semibold leading-snug text-[var(--ink)]">
                {activeHeadline}
              </p>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
              {activeHint}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 pl-5 sm:pl-0">
            <span
              className="font-mono-nums rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)]"
              aria-label={`Elapsed time ${formatCountdown(elapsedSeconds)}`}
            >
              {formatCountdown(elapsedSeconds)}
            </span>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="flex min-h-[30px] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] transition-colors hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>

        {searchFallback && progress?.searchNotice && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-3 py-2 text-xs text-[var(--ink)]">
            <AlertTriangle
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--amber)]"
              aria-hidden="true"
            />
            <span>{progress.searchNotice}</span>
          </div>
        )}

        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {rows.map((row, idx) => {
            const isOddLast = rows.length % 2 === 1 && idx === rows.length - 1;
            return (
              <li
                key={row.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors ${
                  isOddLast ? 'sm:col-span-2' : ''
                } ${
                  row.status === 'active'
                    ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)]/60 font-semibold text-[var(--ink)]'
                    : row.status === 'done'
                    ? 'border-[var(--success-border)]/70 bg-[var(--success-soft)]/60 text-[var(--success)]'
                    : row.status === 'skipped'
                    ? 'border-[var(--amber)]/35 bg-[var(--amber-soft)]/70 text-[var(--amber)]'
                    : 'border-[var(--border)]/70 bg-[var(--surface)]/50 text-[var(--ink-muted)]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                    aria-hidden="true"
                  >
                    {row.status === 'done' ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    ) : row.status === 'active' ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[var(--accent-text)]" />
                    ) : row.status === 'skipped' ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
                    )}
                  </span>
                  <span className="truncate">{row.label}</span>
                </span>
                {row.meta && (
                  <span className="font-mono-nums shrink-0 text-[10.5px] opacity-90">
                    {row.meta}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Tab-matched Skeleton */}
      {activeTab === 'flashcards' ? (
        <div className="flex flex-col gap-4">
          <div className="study-skeleton h-[220px] w-full rounded-3xl" />
          <div className="flex items-center justify-between gap-3">
            <div className="study-skeleton h-10 w-24 rounded-xl" />
            <div className="study-skeleton h-10 w-28 rounded-xl" />
          </div>
        </div>
      ) : activeTab === 'quiz' ? (
        <div className="flex flex-col gap-3.5">
          <div className="grid grid-cols-5 gap-2">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="study-skeleton h-2 rounded-full" />
            ))}
          </div>
          <div className="study-skeleton h-6 w-4/5 rounded-lg" />
          <div className="grid gap-2 pt-1">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="study-skeleton h-12 w-full rounded-2xl" />
            ))}
          </div>
        </div>
      ) : activeTab === 'plan' ? (
        <div className="flex flex-col gap-3.5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex items-start gap-3.5 border-b border-[var(--border)] pb-3.5 last:border-b-0"
            >
              <div className="study-skeleton h-7 w-7 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="study-skeleton h-4 w-44 rounded-md" />
                <div className="study-skeleton h-3.5 w-full rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 rounded-2xl border border-[var(--border)] p-3.5"
            >
              <div className="study-skeleton h-5 w-6 shrink-0 rounded-md" />
              <div className="flex-1 space-y-2">
                <div className="study-skeleton h-3.5 w-full rounded" />
                <div className="study-skeleton h-3.5 w-4/5 rounded" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
