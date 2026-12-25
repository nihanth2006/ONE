import React, { createContext, useContext } from 'react';
import { useIsDark } from '@/store/newThemeStore';
import type { ThemeMode } from '@/constants/newThemePalette';

const NoThemeContext = createContext(false);
/** True inside a bright-accent surface (dark mode primary buttons / selected chips): light text flips to dark. */
const OnAccentContext = createContext(false);

/**
 * Wrap physical objects (glass jars, product photos) whose real-world colours must not be remapped by the theme.
 * Everything inside renders exactly as authored in both modes.
 */
export function NewNoTheme({ children }: { children: React.ReactNode }) {
  return <NoThemeContext.Provider value={true}>{children}</NoThemeContext.Provider>;
}

/** The mode whose colour mapping applies to the calling wrapper, or null when opted out (NewNoTheme). */
export function useThemeMapping(): ThemeMode | null {
  const dark = useIsDark();
  const optedOut = useContext(NoThemeContext);
  if (optedOut) return null;
  return dark ? 'dark' : 'light';
}

/** True when dark-mode colour mapping should apply to the calling wrapper. */
export function useDarkMapping(): boolean {
  return useThemeMapping() === 'dark';
}

export function useOnAccent(): boolean {
  return useContext(OnAccentContext);
}

/** Provides the on-accent flag to the children of an element that paints its own background. */
export function OnAccentProvider({ value, children }: { value: boolean; children: React.ReactNode }) {
  return <OnAccentContext.Provider value={value}>{children}</OnAccentContext.Provider>;
}

/** True inside a parent Text: nested Text inherits its colour, so only a top-level Text gets the theme's default. */
const InsideTextContext = createContext(false);
export function useInsideText(): boolean {
  return useContext(InsideTextContext);
}
export function InsideTextProvider({ children }: { children: React.ReactNode }) {
  return <InsideTextContext.Provider value={true}>{children}</InsideTextContext.Provider>;
}
