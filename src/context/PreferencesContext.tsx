import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { translate, type CopyKey, type Lang } from '../lib/i18n';

export type ThemeMode = 'paper' | 'midnight';

const THEME_KEY = 'novara_theme_v1';
const LANG_KEY = 'novara_lang_v1';

interface PreferencesValue {
  theme: ThemeMode;
  lang: Lang;
  dir: 'ltr' | 'rtl';
  toggleTheme: () => void;
  setTheme: (next: ThemeMode) => void;
  toggleLang: () => void;
  setLang: (next: Lang) => void;
  t: (key: CopyKey) => string;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'midnight' || saved === 'paper') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'midnight' : 'paper';
  }
  return 'paper';
}

function readInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);
  const [lang, setLangState] = useState<Lang>(readInitialLang);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang, dir]);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => (current === 'paper' ? 'midnight' : 'paper'));
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((current) => (current === 'en' ? 'ar' : 'en'));
  }, []);

  const t = useCallback((key: CopyKey) => translate(lang, key), [lang]);

  const value = useMemo<PreferencesValue>(
    () => ({
      theme,
      lang,
      dir,
      toggleTheme,
      setTheme: setThemeState,
      toggleLang,
      setLang: setLangState,
      t,
    }),
    [theme, lang, dir, toggleTheme, toggleLang, t],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used inside PreferencesProvider.');
  return ctx;
}
