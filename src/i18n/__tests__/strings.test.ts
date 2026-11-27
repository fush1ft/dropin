import { cs, en, format, type StringKey } from '../strings';
import { isLanguagePreference, resolveLanguage } from '../language';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  const keys = Object.keys(en) as StringKey[];

  it('has a non-empty Czech string for every English key', () => {
    for (const key of keys) {
      expect(cs[key]?.trim()).toBeTruthy();
    }
    expect(Object.keys(cs).sort()).toEqual([...keys].sort());
  });

  it('uses the same placeholders in both languages', () => {
    for (const key of keys) {
      expect({ key, placeholders: placeholders(cs[key]) }).toEqual({ key, placeholders: placeholders(en[key]) });
    }
  });
});

describe('format', () => {
  it('fills placeholders and leaves unknown ones visible', () => {
    expect(format('Connected — {count} models, {missing}', { count: 3 })).toBe(
      'Connected — 3 models, {missing}',
    );
  });

  it('returns the template untouched without params', () => {
    expect(format('HTTP {status}')).toBe('HTTP {status}');
  });
});

describe('resolveLanguage', () => {
  it('uses an explicit choice regardless of the phone language', () => {
    expect(resolveLanguage('cs', ['en'])).toBe('cs');
    expect(resolveLanguage('en', ['cs'])).toBe('en');
  });

  it('follows the first supported system language', () => {
    expect(resolveLanguage('system', ['de', 'cs', 'en'])).toBe('cs');
    expect(resolveLanguage('system', ['CS'])).toBe('cs');
  });

  it('falls back to English for unsupported or missing system languages', () => {
    expect(resolveLanguage('system', ['de', null])).toBe('en');
    expect(resolveLanguage('system', [])).toBe('en');
  });
});

describe('isLanguagePreference', () => {
  it('accepts only known values', () => {
    expect(isLanguagePreference('system')).toBe(true);
    expect(isLanguagePreference('cs')).toBe(true);
    expect(isLanguagePreference('de')).toBe(false);
    expect(isLanguagePreference(null)).toBe(false);
  });
});
