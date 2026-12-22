export type ThemeId = 'obsidian' | 'studio' | 'paper' | 'forest';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  tagline: string;
  isDark: boolean;
  swatchCanvas: string;
  swatchSurface: string;
  swatchAccent: string;
  swatchInk: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    tagline: 'Deep midnight focus',
    isDark: true,
    swatchCanvas: '#07090F',
    swatchSurface: '#111624',
    swatchAccent: '#6366F1',
    swatchInk: '#EEF1F7',
  },
  {
    id: 'studio',
    name: 'Studio',
    tagline: 'Crisp optical daylight',
    isDark: false,
    swatchCanvas: '#F6F7FB',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#4F46E5',
    swatchInk: '#0F1320',
  },
  {
    id: 'paper',
    name: 'Warm Paper',
    tagline: 'Archival library desk',
    isDark: false,
    swatchCanvas: '#F5F0E6',
    swatchSurface: '#FCF9F3',
    swatchAccent: '#B45309',
    swatchInk: '#1D1812',
  },
  {
    id: 'forest',
    name: 'Matcha',
    tagline: 'Calm botanical dark',
    isDark: true,
    swatchCanvas: '#08110E',
    swatchSurface: '#101D18',
    swatchAccent: '#10B981',
    swatchInk: '#EAF3EE',
  },
];

export const DEFAULT_THEME: ThemeId = 'obsidian';

export function getThemeMeta(id: string | null | undefined): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
