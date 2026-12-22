'use client';

import { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Shuffle,
  Trophy,
} from 'lucide-react';
import type { Flashcard } from '@/lib/study-types';
import { shuffleItems, stepIndex } from '@/lib/study-utils';
import MathText from '@/components/MathText';

interface FlashcardsViewProps {
  cards: Flashcard[];
  knownIds: string[];
  onToggleKnown: (id: string) => void;
  mathMode?: boolean;
}

export default function FlashcardsView({
  cards,
  knownIds,
  onToggleKnown,
  mathMode = false,
}: FlashcardsViewProps) {
  const [deck, setDeck] = useState<Flashcard[]>(cards);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const activeCard = deck[currentIndex];
  const isKnown = activeCard ? knownIds.includes(activeCard.id) : false;
  const allMastered = deck.length > 0 && knownIds.length === deck.length;
  const masteryPct = deck.length ? Math.round((knownIds.length / deck.length) * 100) : 0;
  const paddedCardNum = String(currentIndex + 1).padStart(2, '0');
  const indexGridClass =
    deck.length <= 5
      ? 'grid-cols-5 gap-2'
      : deck.length === 15
      ? 'grid-cols-5 gap-1.5 sm:grid-cols-[repeat(15,minmax(0,1fr))]'
      : 'grid-cols-10 gap-1.5';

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
    } else if (
      event.key === ' ' &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      setIsFlipped((prev) => !prev);
    }
  }

  if (!activeCard) return null;

  return (
    <div className="flex flex-col gap-5" onKeyDown={handleKeyDown}>
      {/* Mastery Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
            <span className="font-mono-nums font-semibold text-[var(--ink)]">
              Card {currentIndex + 1} of {deck.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">
              {knownIds.length}/{deck.length} mastered ({masteryPct}%)
            </span>
          </div>
          <div className="h-1.5 w-44 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className="h-full rounded-full bg-[var(--success)] transition-all duration-300 ease-out"
              style={{ width: `${masteryPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleShuffle}
          className="flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Shuffle Deck</span>
        </button>
      </div>

      {/* Physical Stacked 3D Flip Deck */}
      <div className="relative px-1 pb-3 pt-2 sm:px-3">
        {/* Back stack card 2 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 bottom-0 top-6 rounded-3xl border border-[var(--border)] bg-[var(--surface-subtle)] opacity-55 rotate-[2deg] sm:inset-x-9"
        />
        {/* Back stack card 1 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 bottom-1.5 top-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] opacity-80 -rotate-[1.2deg] sm:inset-x-6"
        />

        {/* Active interactive card */}
        <div className="flashcard-perspective relative z-10 h-[304px] w-full sm:h-[320px]">
          <button
            type="button"
            onClick={() => setIsFlipped((prev) => !prev)}
            aria-pressed={isFlipped}
            aria-label={
              isFlipped
                ? `Flashcard ${currentIndex + 1} answer: ${activeCard.answer}. Click to show question.`
                : `Flashcard ${currentIndex + 1} question: ${activeCard.question}. Click to reveal answer.`
            }
            className="h-full w-full rounded-3xl text-left focus-visible:outline-offset-4"
          >
            <div className={`flashcard-inner ${isFlipped ? 'is-flipped' : ''}`}>
              {/* Front */}
              <div className="flashcard-face card-dot-texture flex flex-col justify-between gap-3 overflow-y-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-6 shadow-md sm:p-8">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono-nums font-semibold text-[var(--accent-text)]">
                    Question · {paddedCardNum}
                  </span>
                  {isKnown && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--success)]">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                      Known
                    </span>
                  )}
                </div>

                <div className="my-auto py-1 font-display text-lg font-semibold leading-snug text-[var(--ink)] sm:text-[22px]">
                  <MathText text={activeCard.question} enabled={mathMode} />
                </div>

                <div className="flex items-end justify-between gap-4 border-t border-[var(--border)] pt-3.5 text-xs text-[var(--ink-muted)]">
                  <span className="min-w-0 leading-snug">
                    {activeCard.hint ? (
                      <>
                        Hint: <MathText text={activeCard.hint} enabled={mathMode} />
                      </>
                    ) : (
                      'Think through your answer first'
                    )}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-[var(--ink-secondary)]">
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Flip
                  </span>
                </div>
              </div>

              {/* Back */}
              <div className="flashcard-face flashcard-back flex flex-col justify-between gap-3 overflow-y-auto rounded-3xl border border-[var(--accent)] bg-[var(--accent-soft)] p-6 shadow-lg sm:p-8">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono-nums font-semibold text-[var(--accent-text)]">
                    Answer · {paddedCardNum}
                  </span>
                  {isKnown && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--success)]">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                      Known
                    </span>
                  )}
                </div>

                <div className="my-auto py-1 text-[15.5px] font-medium leading-relaxed text-[var(--ink)] sm:text-[17px]">
                  <MathText text={activeCard.answer} enabled={mathMode} />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--accent)]/25 pt-3.5 text-xs font-semibold text-[var(--accent-text)]">
                  <span>Click or press Space to flip</span>
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => goRelative(-1)}
            aria-label="Previous flashcard"
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-4 py-2 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <button
            type="button"
            onClick={() => goRelative(1)}
            aria-label="Next flashcard"
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-4 py-2 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] active:scale-[0.98]"
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onToggleKnown(activeCard.id)}
          aria-pressed={isKnown}
          className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-all duration-150 active:scale-[0.98] ${
            isKnown
              ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]'
          }`}
        >
          <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
          <span>{isKnown ? 'Mastered' : 'Mark Known'}</span>
        </button>
      </div>

      {/* Card Index Selector */}
      <div className="flex flex-col gap-2.5">
        <div
          className={`grid ${indexGridClass}`}
          role="group"
          aria-label="Jump to flashcard"
        >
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
                className={`h-2.5 rounded-full transition-all duration-200 ${
                  active
                    ? 'bg-[var(--accent)]'
                    : known
                    ? 'bg-[var(--success)]'
                    : 'bg-[var(--surface-muted)] hover:bg-[var(--border-strong)]'
                }`}
              />
            );
          })}
        </div>

        <p className="hidden text-center text-[11px] text-[var(--ink-muted)] sm:block">
          Keys:{' '}
          <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
            ←
          </kbd>{' '}
          <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
            →
          </kbd>{' '}
          navigate ·{' '}
          <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
            Space
          </kbd>{' '}
          flip
        </p>
      </div>

      {allMastered && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] px-4 py-3.5 text-sm font-semibold text-[var(--success)]"
        >
          <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            All {deck.length} flashcards mastered. Test yourself in the Quiz tab next.
          </span>
        </div>
      )}
    </div>
  );
}
