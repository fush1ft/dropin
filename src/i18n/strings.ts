/**
 * UI strings. English is the source of truth: every key added here must also
 * be added to `cs`, which the type below enforces and a unit test double-checks
 * (non-empty values, matching `{placeholders}`).
 */
export const en = {
  appName: 'DropIn',

  homeTitle: 'DropIn',
  homeTagline: 'Your voice assistant for the slope.',
  setupHeading: 'Setup',
  setupGroqKey: 'Groq API key',
  setupGroqKeyMissing: 'Not set — the assistant needs it to understand you.',
  setupGroqKeySaved: 'Saved on this phone.',
  setupLanguage: 'Language',
  rideHeading: 'Ride mode',
  rideComingSoon:
    'Wake word, Spotify control and telemetry arrive in the next milestones. This build sets up the app and your Groq key.',
  openSettings: 'Open settings',

  settingsTitle: 'Settings',
  languageHeading: 'Language',
  languageHint: 'Used for the app and, later, for what the assistant says.',
  languageSystem: 'System default ({language})',
  languageEnglish: 'English',
  languageCzech: 'Čeština',

  groqHeading: 'Groq API key',
  groqHint:
    'DropIn has no server: your phone talks to Groq directly with your own key, which is stored encrypted on this device only.',
  groqGetKey: 'Get a key at console.groq.com',
  groqPlaceholder: 'gsk_…',
  groqSave: 'Save key',
  groqTest: 'Test connection',
  groqRemove: 'Remove key',
  groqSaved: 'Key saved.',
  groqRemoved: 'Key removed.',
  groqEmpty: 'Paste a key first.',
  groqTesting: 'Testing…',
  groqOk: 'Connected — {count} models available.',
  groqInvalidKey: 'Groq rejected this key. Check that it was copied whole.',
  groqNetwork: 'Could not reach Groq. Check your connection.',
  groqHttp: 'Groq answered with an error (HTTP {status}). Try again later.',
  groqNoKey: 'Save a key before testing it.',
} as const;

export type StringKey = keyof typeof en;
export type Strings = Record<StringKey, string>;

export const cs: Strings = {
  appName: 'DropIn',

  homeTitle: 'DropIn',
  homeTagline: 'Tvůj hlasový asistent na svah.',
  setupHeading: 'Nastavení',
  setupGroqKey: 'API klíč ke Groqu',
  setupGroqKeyMissing: 'Chybí — bez něj ti asistent nebude rozumět.',
  setupGroqKeySaved: 'Uložený v tomhle telefonu.',
  setupLanguage: 'Jazyk',
  rideHeading: 'Režim jízdy',
  rideComingSoon:
    'Probouzení hlasem, ovládání Spotify a telemetrie přijdou v dalších krocích. Tahle verze připraví appku a tvůj klíč ke Groqu.',
  openSettings: 'Otevřít nastavení',

  settingsTitle: 'Nastavení',
  languageHeading: 'Jazyk',
  languageHint: 'Platí pro appku a později i pro to, co říká asistent.',
  languageSystem: 'Podle systému ({language})',
  languageEnglish: 'English',
  languageCzech: 'Čeština',

  groqHeading: 'API klíč ke Groqu',
  groqHint:
    'DropIn nemá žádný server: telefon se ke Groqu připojuje přímo s tvým vlastním klíčem, který je uložený zašifrovaně jen v tomhle zařízení.',
  groqGetKey: 'Klíč získáš na console.groq.com',
  groqPlaceholder: 'gsk_…',
  groqSave: 'Uložit klíč',
  groqTest: 'Otestovat připojení',
  groqRemove: 'Smazat klíč',
  groqSaved: 'Klíč uložen.',
  groqRemoved: 'Klíč smazán.',
  groqEmpty: 'Nejdřív vlož klíč.',
  groqTesting: 'Testuji…',
  groqOk: 'Připojeno — dostupných modelů: {count}.',
  groqInvalidKey: 'Groq tenhle klíč odmítl. Zkontroluj, že je zkopírovaný celý.',
  groqNetwork: 'Groq není dostupný. Zkontroluj připojení.',
  groqHttp: 'Groq vrátil chybu (HTTP {status}). Zkus to později.',
  groqNoKey: 'Před testem klíč nejdřív ulož.',
};

/** Replaces `{name}` placeholders with values from `params`. */
export function format(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
