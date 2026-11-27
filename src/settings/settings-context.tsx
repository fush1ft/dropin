import { useLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  resolveLanguage,
  stringsFor,
  type Language,
  type LanguagePreference,
} from '@/i18n/language';
import { format, type StringKey } from '@/i18n/strings';

import * as storage from './storage';

type Translate = (key: StringKey, params?: Record<string, string | number>) => string;

type SettingsValue = {
  /** False until stored settings have been read; screens can wait on it. */
  loaded: boolean;
  languagePreference: LanguagePreference;
  language: Language;
  /** The language "system" currently resolves to, for labelling that option. */
  systemLanguage: Language;
  setLanguagePreference: (preference: LanguagePreference) => Promise<void>;
  t: Translate;
  hasGroqKey: boolean;
  saveGroqKey: (key: string) => Promise<void>;
  deleteGroqKey: () => Promise<void>;
  /** Reads the key on demand so it is not kept in React state longer than needed. */
  readGroqKey: () => Promise<string | null>;
};

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const locales = useLocales();
  const [loaded, setLoaded] = useState(false);
  const [languagePreference, setPreferenceState] = useState<LanguagePreference>('system');
  const [hasGroqKey, setHasGroqKey] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [preference, key] = await Promise.all([
        storage.loadLanguagePreference(),
        storage.loadGroqKey().catch(() => null),
      ]);
      if (cancelled) return;
      setPreferenceState(preference);
      setHasGroqKey(Boolean(key));
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const systemCodes = locales.map((locale) => locale.languageCode);
  const systemLanguage = resolveLanguage('system', systemCodes);
  const language = resolveLanguage(languagePreference, systemCodes);

  const setLanguagePreference = useCallback(async (preference: LanguagePreference) => {
    setPreferenceState(preference);
    await storage.saveLanguagePreference(preference);
  }, []);

  const saveGroqKey = useCallback(async (key: string) => {
    await storage.saveGroqKey(key);
    setHasGroqKey(true);
  }, []);

  const deleteGroqKey = useCallback(async () => {
    await storage.deleteGroqKey();
    setHasGroqKey(false);
  }, []);

  const value = useMemo<SettingsValue>(() => {
    const strings = stringsFor(language);
    return {
      loaded,
      languagePreference,
      language,
      systemLanguage,
      setLanguagePreference,
      t: (key, params) => format(strings[key], params),
      hasGroqKey,
      saveGroqKey,
      deleteGroqKey,
      readGroqKey: storage.loadGroqKey,
    };
  }, [
    loaded,
    languagePreference,
    language,
    systemLanguage,
    setLanguagePreference,
    hasGroqKey,
    saveGroqKey,
    deleteGroqKey,
  ]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings must be used inside <SettingsProvider>');
  return value;
}
