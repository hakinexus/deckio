'use client';

import { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Shuffle,
} from 'lucide-react';
import type { Flashcard } from '@/lib/study-types';
import { shuffleItems, stepIndex } from '@/lib/study-utils';

interface FlashcardsViewProps {
  cards: Flashcard[];
  knownIds: string[];
  onToggleKnown: (id: string) => void;
}

export default function FlashcardsView({
  cards,
  knownIds,
  onToggleKnown,
}: FlashcardsViewProps) {
  const [deck, setDeck] = useState<Flashcard[]>(cards);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const activeCard = deck[currentIndex];
  const isKnown = activeCard ? knownIds.includes(activeCard.id) : false;

  function goRelative(delta: number) {
    setIsFlipped(false);
    setCurrentIndex((prev) => stepIndex(prev, delta, deck.length));
  }

  function handleShuffle() {
    setIsFlipped(false);
    setDeck((prev) => shuffleItems(prev));
    setCurrentIndex(0);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goRelative(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goRelative(-1);
    }
  }

  if (!activeCard) {
    return null;
  }

  return (
    <div className="flex flex-col gap-5" onKeyDown={handleKeyDown}>
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
          <span className="font-mono-nums font-semibold text-[var(--ink)]">
            Card {currentIndex + 1} of {deck.length}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-nums">
            {knownIds.length} of {deck.length} marked known
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            className="flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Shuffle</span>
          </button>
        </div>
      </div>

      {/* 3D Flip Card */}
      <div className="flashcard-perspective h-[288px] w-full sm:h-[304px]">
        <button
          type="button"
          onClick={() => setIsFlipped((prev) => !prev)}
          aria-pressed={isFlipped}
          aria-label={
            isFlipped
              ? `Flashcard ${currentIndex + 1} answer: ${activeCard.answer}. Click to show question.`
              : `Flashcard ${currentIndex + 1} question: ${activeCard.question}. Click to reveal answer.`
          }
          className="h-full w-full rounded-2xl text-left focus-visible:outline-offset-4"
        >
          <div className={`flashcard-inner ${isFlipped ? 'is-flipped' : ''}`}>
            {/* Front face */}
            <div className="flashcard-face flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--canvas)] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                <span className="font-medium text-[var(--accent-text)]">Question</span>
                {isKnown && (
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--success)]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Known
                  </span>
                )}
              </div>

              <p className="my-auto py-1 font-display text-lg font-semibold leading-snug text-[var(--ink)] sm:text-xl">
                {activeCard.question}
              </p>

              <div className="flex items-end justify-between gap-4 text-xs text-[var(--ink-muted)]">
                <span className="leading-snug">
                  {activeCard.hint ? `Hint: ${activeCard.hint}` : 'Think first, then flip'}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--ink-secondary)]">
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Flip
                </span>
              </div>
            </div>

            {/* Back face */}
            <div className="flashcard-face flashcard-back flex flex-col justify-between rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--accent-text)]">Answer</span>
                {isKnown && (
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--success)]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Known
                  </span>
                )}
              </div>

              <p className="my-auto py-3 text-[15px] font-medium leading-relaxed text-[var(--ink)] sm:text-base">
                {activeCard.answer}
              </p>

              <div className="flex items-center justify-end gap-1 text-xs font-medium text-[var(--accent-text)]">
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show question</span>
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* Navigation & Mastery Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => goRelative(-1)}
            aria-label="Previous flashcard"
            className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-4 py-2 text-sm font-medium text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <button
            type="button"
            onClick={() => goRelative(1)}
            aria-label="Next flashcard"
            className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-4 py-2 text-sm font-medium text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onToggleKnown(activeCard.id)}
          aria-pressed={isKnown}
          className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors duration-150 ${
            isKnown
              ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]'
          }`}
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>{isKnown ? 'Marked Known' : 'Mark Known'}</span>
        </button>
      </div>

      {/* Card Index Stepper */}
      <div className="flex items-center gap-2" role="group" aria-label="Jump to flashcard">
        {deck.map((card, idx) => {
          const active = idx === currentIndex;
          const known = knownIds.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setIsFlipped(false);
                setCurrentIndex(idx);
              }}
              aria-label={`Go to card ${idx + 1}${known ? ' (known)' : ''}`}
              aria-current={active ? 'true' : undefined}
              className={`h-2 flex-1 rounded-full transition-colors duration-150 ${
                active
                  ? 'bg-[var(--accent)]'
                  : known
                  ? 'bg-[var(--success)]/70 hover:bg-[var(--success)]'
                  : 'bg-[var(--surface-muted)] hover:bg-[var(--border-strong)]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
