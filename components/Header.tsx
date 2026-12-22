'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpenCheck, Check, ChevronDown, Palette } from 'lucide-react';
import type { StudyTab } from '@/lib/study-types';
import { THEMES, type ThemeId, getThemeMeta } from '@/lib/themes';

interface HeaderProps {
  activeTab: StudyTab;
  onSelectTab: (tab: StudyTab) => void;
  themeId: ThemeId;
  onSelectTheme: (themeId: ThemeId) => void;
}

const NAV_ITEMS: Array<{ id: StudyTab; label: string }> = [
  { id: 'summary', label: 'Summary' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'plan', label: 'Study Plan' },
];

export default function Header({
  activeTab,
  onSelectTab,
  themeId,
  onSelectTheme,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const activeTheme = getThemeMeta(themeId);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 lg:px-8">
      <div className="studio-float mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-2xl px-3.5 sm:h-[60px] sm:px-5 lg:gap-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="#top"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap font-display text-[17px] font-bold tracking-tight text-[var(--ink)] focus-visible:rounded-lg sm:text-lg"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] shadow-[0_1px_0_rgba(255,255,255,0.28)_inset,0_2px_6px_-2px_rgba(0,0,0,0.28)]"
            aria-hidden="true"
          >
            <BookOpenCheck className="h-[17px] w-[17px]" strokeWidth={2.25} />
          </span>
          <span>StudySnap AI</span>
        </a>

        {/* Zone 2: Floating spring-pill nav */}
        <nav
          aria-label="Study kit sections"
          className="hidden items-center gap-1 rounded-xl bg-[var(--surface-subtle)]/80 p-1 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="header-active-nav"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Studio Switcher */}
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Change theme (current: ${activeTheme.name})`}
            className="flex min-h-[38px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
          >
            <span
              className="h-3.5 w-3.5 rounded-full border border-white/20 ring-1 ring-black/10"
              style={{ backgroundColor: activeTheme.swatchAccent }}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{activeTheme.name}</span>
            <Palette className="h-3.5 w-3.5 text-[var(--ink-muted)] sm:hidden" aria-hidden="true" />
            <ChevronDown
              className={`h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform duration-150 ${
                menuOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                role="menu"
                aria-label="Choose studio theme"
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="absolute right-0 mt-2.5 w-64 origin-top-right rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-2 shadow-[var(--shadow-float)]"
              >
                <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                  Studio Theme
                </p>
                <div className="flex flex-col gap-1">
                  {THEMES.map((theme) => {
                    const selected = theme.id === themeId;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          onSelectTheme(theme.id);
                          setMenuOpen(false);
                        }}
                        className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 ${
                          selected
                            ? 'bg-[var(--accent-soft)] text-[var(--ink)]'
                            : 'text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        {/* Mini live palette preview tile */}
                        <span
                          className="flex h-8 w-10 shrink-0 items-center justify-center rounded-lg border border-black/15 shadow-xs"
                          style={{ backgroundColor: theme.swatchCanvas }}
                          aria-hidden="true"
                        >
                          <span
                            className="flex h-5 w-7 items-center justify-between rounded px-1"
                            style={{ backgroundColor: theme.swatchSurface }}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: theme.swatchAccent }}
                            />
                            <span
                              className="h-1 w-2.5 rounded-full opacity-70"
                              style={{ backgroundColor: theme.swatchInk }}
                            />
                          </span>
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold leading-tight text-[var(--ink)]">
                            {theme.name}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-tight text-[var(--ink-muted)]">
                            {theme.tagline}
                          </p>
                        </div>

                        {selected && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[var(--accent-text)]"
                            strokeWidth={2.5}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
