import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkTheme, LightTheme, ThemeMode, ThemeStorageKey } from '@/constants/newThemePalette';

interface NewThemeState {
  mode: ThemeMode;
  /** True once the persisted choice has been read (avoids a light flash for dark-mode users). */
  hydrated: boolean;
  /** Incremented on each switch so the transition veil can play exactly once per pull. */
  switchId: number;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

export const useNewThemeStore = create<NewThemeState>()(
  persist(
    (set, get) => ({
      mode: 'light',
      hydrated: false,
      switchId: 0,
      setMode: (mode) => {
        if (get().mode === mode) return;
        set({ mode, switchId: get().switchId + 1 });
      },
      toggle: () => set({ mode: get().mode === 'dark' ? 'light' : 'dark', switchId: get().switchId + 1 }),
    }),
    {
      name: ThemeStorageKey,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ mode: s.mode }),
      onRehydrateStorage: () => () => {
        useNewThemeStore.setState({ hydrated: true });
      },
    },
  ),
);

export const useThemeMode = (): ThemeMode => useNewThemeStore((s) => s.mode);
export const useIsDark = (): boolean => useNewThemeStore((s) => s.mode === 'dark');
export const getThemeMode = (): ThemeMode => useNewThemeStore.getState().mode;
export const toggleTheme = () => useNewThemeStore.getState().toggle();

/** Keep the browser document (page background, form controls, address bar colour) in step with the mode on web. */
function syncWebDocument(mode: ThemeMode) {
  // Deliberately no 'react-native' import here: the themed react-native wrapper imports this store.
  if (typeof document === 'undefined' || typeof document.documentElement === 'undefined') return;
  const bg = mode === 'dark' ? DarkTheme.page : LightTheme.page;
  document.documentElement.style.backgroundColor = bg;
  document.documentElement.style.colorScheme = mode;
  if (document.body) document.body.style.backgroundColor = bg;
  let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = mode === 'dark' ? DarkTheme.page : LightTheme.accentDeep;
  document.documentElement.setAttribute('data-theme', mode);
}

syncWebDocument(useNewThemeStore.getState().mode);
useNewThemeStore.subscribe((s, prev) => {
  if (s.mode !== prev.mode) syncWebDocument(s.mode);
});
