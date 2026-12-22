'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDownRight, BookMarked, Check, RotateCw } from 'lucide-react';

interface HeroSectionProps {
  onStartTyping: () => void;
  onTryBiologySample: () => void;
}

export default function HeroSection({
  onStartTyping,
  onTryBiologySample,
}: HeroSectionProps) {
  const [previewFlipped, setPreviewFlipped] = useState(false);

  return (
    <section
      aria-label="StudySnap AI overview"
      className="grid grid-cols-1 items-center gap-8 pb-8 pt-6 sm:pb-10 sm:pt-8 lg:grid-cols-12 lg:gap-10 lg:pb-12 lg:pt-10"
    >
      {/* Left: Commanding Typographic Hero */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="lg:col-span-7"
      >
        <h1 className="text-balance font-display text-[clamp(2.35rem,4.9vw,4.1rem)] font-bold leading-[1.03] tracking-[-0.035em] text-[var(--ink)]">
          Messy notes in.
          <span className="block text-[var(--accent-text)]">Exam mastery out.</span>
        </h1>

        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[var(--ink-secondary)] sm:text-[17px]">
          Drop in chaotic lecture scraps or snap a textbook page. Get a concise summary, 5 flip flashcards, a scored quiz, and a timed 3-step plan in seconds.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartTyping}
            className="flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-[var(--accent-ink)] shadow-sm transition-all duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.98]"
          >
            <span>Open Study Desk</span>
            <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTryBiologySample}
            className="flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-3 text-sm font-semibold text-[var(--ink)] transition-colors duration-150 hover:border-[var(--accent)] hover:bg-[var(--surface-elevated)] active:scale-[0.98]"
          >
            <span>Try AP Biology Sample</span>
          </button>
        </div>

        <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)]">
          <span>Summary</span>
          <span aria-hidden="true">·</span>
          <span>5 Flashcards</span>
          <span aria-hidden="true">·</span>
          <span>Scored Quiz</span>
          <span aria-hidden="true">·</span>
          <span>3-Step Focus Plan</span>
          <span aria-hidden="true">·</span>
          <span>No login needed</span>
        </p>
      </motion.div>

      {/* Right: Interactive Layered Studio Preview */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="relative hidden sm:block lg:col-span-5"
      >
        <div className="relative mx-auto max-w-[420px] pb-5 pt-2 lg:ml-auto lg:mr-0">
          {/* Subtle back summary sheet */}
          <div
            aria-hidden="true"
            className="studio-card absolute -top-2 right-2 w-[78%] rotate-[2.5deg] rounded-2xl p-4 opacity-75"
          >
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--accent-text)]">
              <BookMarked className="h-3.5 w-3.5" />
              <span>Summary Sheet</span>
            </div>
            <div className="mt-2.5 space-y-2">
              <div className="h-2 w-full rounded-full bg-[var(--surface-muted)]" />
              <div className="h-2 w-5/6 rounded-full bg-[var(--surface-muted)]" />
              <div className="h-2 w-2/3 rounded-full bg-[var(--surface-subtle)]" />
            </div>
          </div>

          {/* Interactive mini flip flashcard */}
          <div className="flashcard-perspective relative z-10 mt-10 h-[196px] w-full">
            <button
              type="button"
              onClick={() => setPreviewFlipped((prev) => !prev)}
              aria-pressed={previewFlipped}
              aria-label={
                previewFlipped
                  ? 'Interactive preview card showing answer. Click to flip back.'
                  : 'Interactive preview flashcard. Click to flip and preview the interaction.'
              }
              className="h-full w-full rounded-2xl text-left focus-visible:outline-offset-4"
            >
              <div className={`flashcard-inner ${previewFlipped ? 'is-flipped' : ''}`}>
                <div className="flashcard-face studio-card card-dot-texture flex flex-col justify-between rounded-2xl p-5">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[var(--accent-text)]">Flashcard Preview</span>
                    <span className="font-mono-nums text-[var(--ink-muted)]">1 / 5</span>
                  </div>
                  <p className="font-display text-lg font-semibold leading-snug text-[var(--ink)]">
                    Which stage of cellular respiration produces the most ATP?
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                    <span>Click to test the flip</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)]">
                      <RotateCw className="h-3 w-3" aria-hidden="true" />
                      Flip
                    </span>
                  </div>
                </div>

                <div className="flashcard-face flashcard-back flex flex-col justify-between rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-5 shadow-lg">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--accent-text)]">
                    <span>Answer</span>
                    <span className="inline-flex items-center gap-1 text-[var(--success)]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Active recall
                    </span>
                  </div>
                  <p className="text-sm font-medium leading-relaxed text-[var(--ink)]">
                    Oxidative phosphorylation (electron transport chain + chemiosmosis) generates about 26 to 28 ATP.
                  </p>
                  <div className="flex justify-end text-[11px] font-medium text-[var(--accent-text)]">
                    Click to flip back
                  </div>
                </div>
              </div>
            </button>
          </div>

          {/* Floating mini quiz mastery badge card */}
          <div
            aria-hidden="true"
            className="studio-float relative z-20 -mt-1.5 ml-auto mr-3 flex w-fit items-center gap-3 rounded-xl px-3.5 py-2.5"
          >
            <svg width="36" height="36" viewBox="0 0 36 36" className="-rotate-90">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="var(--surface-muted)"
                strokeWidth="3.5"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="var(--success)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="87.96"
                strokeDashoffset="17.59"
              />
            </svg>
            <div className="pr-1">
              <p className="font-mono-nums text-xs font-semibold text-[var(--ink)]">
                4 / 5 · 80%
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">Instant quiz score</p>
            </div>
          </div>

          <p className="mt-2.5 text-right text-[11px] text-[var(--ink-muted)]">
            Interactive preview — real kits build below from your notes
          </p>
        </div>
      </motion.div>
    </section>
  );
}
