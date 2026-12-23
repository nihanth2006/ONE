import React, { createContext, useContext } from 'react';
import { useIsDark } from '@/store/newThemeStore';

const NoThemeContext = createContext(false);

/**
 * Wrap physical objects (glass jars, product photos) whose real-world colours must not be remapped by dark mode.
 * Everything inside renders exactly as authored in both modes.
 */
export function NewNoTheme({ children }: { children: React.ReactNode }) {
  return <NoThemeContext.Provider value={true}>{children}</NoThemeContext.Provider>;
}

/** True when dark-mode colour mapping should apply to the calling wrapper. */
export function useDarkMapping(): boolean {
  const dark = useIsDark();
  const optedOut = useContext(NoThemeContext);
  return dark && !optedOut;
}
