import { cs, en, type Strings } from './strings';

export const LANGUAGES = ['en', 'cs'] as const;
export type Language = (typeof LANGUAGES)[number];

/** What the user picked in settings; `system` follows the phone's language. */
export type LanguagePreference = 'system' | Language;

export const DEFAULT_LANGUAGE: Language = 'en';

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'system' || LANGUAGES.includes(value as Language);
}

/**
 * Picks the app language. With `system`, the first of the phone's preferred
 * languages that DropIn supports wins; anything unsupported falls back to
 * English, the app's primary language.
 */
export function resolveLanguage(
  preference: LanguagePreference,
  systemLanguageCodes: readonly (string | null | undefined)[],
): Language {
  if (preference !== 'system') return preference;
  for (const code of systemLanguageCodes) {
    const normalized = code?.toLowerCase();
    const match = LANGUAGES.find((language) => language === normalized);
    if (match) return match;
  }
  return DEFAULT_LANGUAGE;
}

export function stringsFor(language: Language): Strings {
  return language === 'cs' ? cs : en;
}
