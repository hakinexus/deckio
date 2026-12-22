'use client';

import { motion } from 'motion/react';
import {
  ArrowDownRight,
  BookMarked,
  FileUp,
  HelpCircle,
  Layers,
  ListChecks,
} from 'lucide-react';
import type { StudyTab } from '@/lib/study-types';

interface HeroSectionProps {
  onStartTyping: () => void;
  onUploadPhoto: () => void;
  activeTab: StudyTab;
  onSelectSection: (tab: StudyTab) => void;
}

const KIT_MODULES: Array<{
  id: StudyTab;
  index: string;
  title: string;
  detail: string;
  icon: typeof BookMarked;
}> = [
  {
    id: 'summary',
    index: '01',
    title: 'Summary Sheet',
    detail: 'Key takeaways & glossary',
    icon: BookMarked,
  },
  {
    id: 'flashcards',
    index: '02',
    title: '5 Flip Flashcards',
    detail: '3D active recall deck',
    icon: Layers,
  },
  {
    id: 'quiz',
    index: '03',
    title: 'Scored Quiz',
    detail: '5 MCQs with explanations',
    icon: HelpCircle,
  },
  {
    id: 'plan',
    index: '04',
    title: 'Focus Plan',
    detail: '3 timed study steps',
    icon: ListChecks,
  },
];

export default function HeroSection({
  onStartTyping,
  onUploadPhoto,
  activeTab,
  onSelectSection,
}: HeroSectionProps) {
  return (
    <section
      aria-label="StudySnap AI overview"
      className="grid grid-cols-1 items-center gap-8 pb-8 pt-7 sm:pb-10 sm:pt-9 lg:grid-cols-12 lg:gap-12 lg:pb-12 lg:pt-11"
    >
      {/* Left: Commanding Editorial Hero */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
        className="lg:col-span-7"
      >
        <h1 className="text-balance font-display text-[clamp(2.4rem,5vw,4.15rem)] font-bold leading-[1.03] tracking-[-0.036em] text-[var(--ink)]">
          Messy notes in.
          <span className="block text-[var(--accent-text)]">Exam mastery out.</span>
        </h1>

        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[var(--ink-secondary)] sm:text-[17px]">
          Paste your lecture notes or upload a PDF, .txt file, or photo of a textbook page. Get a concise summary, five flip flashcards, a scored quiz, and a timed study plan built straight from your own material.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartTyping}
            className="group flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-[var(--accent-ink)] shadow-sm transition-all duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.98]"
          >
            <span>Paste Your Notes</span>
            <ArrowDownRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:translate-y-0.5"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={onUploadPhoto}
            className="flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-3 text-sm font-semibold text-[var(--ink)] shadow-xs transition-colors duration-150 hover:border-[var(--accent)] hover:bg-[var(--surface-elevated)] active:scale-[0.98]"
          >
            <FileUp className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Upload a File</span>
          </button>
        </div>

        <p className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[var(--ink-muted)]">
          <span>Your notes only</span>
          <span aria-hidden="true">·</span>
          <span>No login</span>
          <span aria-hidden="true">·</span>
          <span>Saved locally</span>
        </p>
      </motion.div>

      {/* Right: Interactive Archival Index Card Grid (zero mock data) */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.58, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="hidden sm:block lg:col-span-5"
      >
        <div className="relative mx-auto max-w-[440px] lg:ml-auto lg:mr-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 rounded-[28px] border border-[var(--border)]/70 bg-[var(--surface-subtle)]/45 rotate-[1.4deg]"
          />
          <div className="studio-card relative rounded-3xl p-4 sm:p-5">
            <div className="mb-3.5 flex items-center justify-between border-b border-[var(--border)] pb-3">
              <span className="font-display text-sm font-semibold text-[var(--ink)]">
                Inside every study kit
              </span>
              <span className="font-mono-nums text-[11px] font-medium text-[var(--ink-muted)]">
                4 tools
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {KIT_MODULES.map((mod) => {
                const Icon = mod.icon;
                const isSelected = activeTab === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onSelectSection(mod.id)}
                    className={`group flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all duration-150 active:scale-[0.98] ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70 shadow-xs'
                        : 'border-[var(--border)] bg-[var(--canvas)]/70 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                          isSelected
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--accent-text)] group-hover:bg-[var(--accent-soft)]'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="font-mono-nums text-[11px] font-medium text-[var(--ink-muted)]">
                        {mod.index}
                      </span>
                    </div>
                    <p className="mt-3 font-display text-[13.5px] font-semibold leading-tight text-[var(--ink)]">
                      {mod.title}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-snug text-[var(--ink-muted)]">
                      {mod.detail}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
