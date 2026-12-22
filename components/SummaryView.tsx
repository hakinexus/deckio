'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Search, Star } from 'lucide-react';
import type { StudyKit } from '@/lib/study-types';
import MathText from '@/components/MathText';

interface SummaryViewProps {
  kit: StudyKit;
}

export default function SummaryView({ kit }: SummaryViewProps) {
  const mathMode = Boolean(kit.mathMode);
  const [copied, setCopied] = useState(false);
  const [pinnedIndices, setPinnedIndices] = useState<number[]>([]);
  const [filterPinned, setFilterPinned] = useState(false);
  const [termQuery, setTermQuery] = useState('');

  const displayedTakeaways = kit.summary
    .map((text, index) => ({ text, index }))
    .filter((item) => (!filterPinned ? true : pinnedIndices.includes(item.index)));

  const filteredTerms = kit.keyTerms.filter((entry) => {
    const q = termQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.term.toLowerCase().includes(q) ||
      entry.definition.toLowerCase().includes(q)
    );
  });

  function togglePin(index: number) {
    setPinnedIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  }

  async function handleCopySummary() {
    const text = [
      `${kit.title} (${kit.subject})`,
      '',
      ...kit.summary.map((point, idx) => `${idx + 1}. ${point}`),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
            Key Takeaways
          </h3>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            {kit.summary.length} takeaways · star hard points to review last
            {mathMode ? ' · Math mode' : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {pinnedIndices.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterPinned((prev) => !prev)}
              aria-pressed={filterPinned}
              className={`flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterPinned
                  ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]'
                  : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              <Star className="h-3.5 w-3.5" fill={filterPinned ? 'currentColor' : 'none'} aria-hidden="true" />
              <span className="font-mono-nums">
                {filterPinned ? 'All' : `Pinned (${pinnedIndices.length})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopySummary}
            className="flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Takeaway Sheet */}
      {filterPinned && displayedTakeaways.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--canvas)]/60 px-5 py-8 text-center">
          <p className="text-sm font-medium text-[var(--ink-secondary)]">
            No pinned takeaways left.
          </p>
          <button
            type="button"
            onClick={() => setFilterPinned(false)}
            className="text-xs font-semibold text-[var(--accent-text)] underline-offset-4 hover:underline"
          >
            Show all takeaways
          </button>
        </div>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {displayedTakeaways.map(({ text, index }) => {
            const isPinned = pinnedIndices.includes(index);
            return (
              <li
                key={index}
                className={`group flex items-start gap-3.5 rounded-2xl border p-4 transition-colors duration-150 ${
                  isPinned
                    ? 'border-[var(--amber)]/50 bg-[var(--amber-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--canvas)]/70 hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="font-mono-nums flex h-6 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent-text)]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className="min-w-0 flex-1 text-[14.5px] leading-relaxed text-[var(--ink)]">
                  <MathText text={text} enabled={mathMode} />
                </p>
                <button
                  type="button"
                  onClick={() => togglePin(index)}
                  aria-pressed={isPinned}
                  aria-label={isPinned ? `Unpin takeaway ${index + 1}` : `Pin takeaway ${index + 1} for review`}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    isPinned
                      ? 'text-[var(--amber)]'
                      : 'text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Star
                    className="h-4 w-4"
                    fill={isPinned ? 'currentColor' : 'none'}
                    strokeWidth={2}
                  />
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {/* Key Terms Glossary */}
      {kit.keyTerms.length > 0 && (
        <div className="border-t border-[var(--border)] pt-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <h4 className="font-display text-sm font-semibold text-[var(--ink)]">
              Key Terms Glossary{' '}
              <span className="font-mono-nums ml-1 text-xs font-normal text-[var(--ink-muted)]">
                {filteredTerms.length}
              </span>
            </h4>

            {kit.keyTerms.length >= 4 && (
              <div className="relative w-full sm:w-52">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={termQuery}
                  onChange={(e) => setTermQuery(e.target.value)}
                  placeholder="Filter terms..."
                  aria-label="Filter key terms"
                  className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] pl-8 pr-3 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            )}
          </div>

          {filteredTerms.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
              No terms match &ldquo;{termQuery}&rdquo;.
            </p>
          ) : (
            <dl className="grid gap-3 sm:grid-cols-2">
              {filteredTerms.map((item, idx) => (
                <div
                  key={`${item.term}-${idx}`}
                  className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 p-3.5 transition-colors hover:border-[var(--border-strong)]"
                >
                  <dt className="text-sm font-semibold text-[var(--accent-text)]">
                    <MathText text={item.term} enabled={mathMode} />
                  </dt>
                  <dd className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-[13px]">
                    <MathText text={item.definition} enabled={mathMode} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {/* Grounded Live Web Sources */}
      {kit.sources && kit.sources.length > 0 && (
        <div className="border-t border-[var(--border)] pt-5">
          <div className="mb-3 flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <h4 className="font-display text-sm font-semibold text-[var(--ink)]">
              Live Web Sources
            </h4>
            <span className="font-mono-nums text-xs text-[var(--ink-muted)]">
              {kit.sources.length}
            </span>
          </div>

          <ul className="grid gap-2 sm:grid-cols-2">
            {kit.sources.map((source) => (
              <li key={source.url}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)]/65 px-3 py-2.5 transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--accent-soft)]/35"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[var(--ink)] group-hover:text-[var(--accent-text)]">
                      {source.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                      {source.hostname}
                    </p>
                  </div>
                  <ExternalLink
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-colors group-hover:text-[var(--accent-text)]"
                    aria-hidden="true"
                  />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
