/**
 * Light / dark palettes for the global theme system.
 * Light = the existing brand palette (see newBrandDesign.ts). Dark = deep forest green / near-black.
 */
export type ThemeMode = 'light' | 'dark';

export const LightTheme = {
  page: '#F1FBEA',
  card: '#FFFFFF',
  border: '#D5EBCB',
  text: '#173B22',
  textSecondary: '#4F6A57',
  accent: '#087B2E',
} as const;

export const DarkTheme = {
  page: '#08120C',
  pageAlt: '#0B1810',
  card: '#12231A',
  cardRaised: '#183024',
  border: '#26402F',
  text: '#EAF7E4',
  textSecondary: '#A8C4AE',
  textMuted: '#7F9A86',
  accent: '#63D083',
  emeraldButton: '#087B2E',
} as const;

/** Header gradient per mode (white title / icons stay readable in both). */
export const HeaderGradients: Record<ThemeMode, readonly [string, string, string]> = {
  light: ['#075B25', '#087B2E', '#198C32'],
  dark: ['#03150B', '#06401A', '#0B5E28'],
};

export const ThemeStorageKey = 'picklepro-theme-mode-v1';
