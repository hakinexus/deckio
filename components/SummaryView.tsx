'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { StudyKit } from '@/lib/study-types';

interface SummaryViewProps {
  kit: StudyKit;
}

export default function SummaryView({ kit }: SummaryViewProps) {
  const [copied, setCopied] = useState(false);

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
      {/* Header row */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
            Key Takeaways
          </h3>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            {kit.summary.length} essential points distilled from your notes
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopySummary}
          className="flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Summary</span>
            </>
          )}
        </button>
      </div>

      {/* Bullet-point takeaways with clean editorial numbering */}
      <ol className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {kit.summary.map((point, idx) => (
          <li key={idx} className="flex items-start gap-4 py-3.5">
            <span className="font-mono-nums mt-0.5 w-6 shrink-0 text-xs font-semibold text-[var(--accent-text)]">
              0{idx + 1}
            </span>
            <p className="text-[15px] leading-relaxed text-[var(--ink)]">{point}</p>
          </li>
        ))}
      </ol>

      {/* Key Terms Glossary */}
      {kit.keyTerms.length > 0 && (
        <div>
          <h4 className="mb-3 font-display text-sm font-semibold text-[var(--ink)]">
            Key Terms to Remember
          </h4>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {kit.keyTerms.map((item, idx) => (
              <div
                key={`${item.term}-${idx}`}
                className="border-b border-[var(--border)] pb-3 last:border-b-0 sm:last:border-b"
              >
                <dt className="text-sm font-semibold text-[var(--ink)]">{item.term}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {item.definition}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
