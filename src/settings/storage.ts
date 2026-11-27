import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { isLanguagePreference, type LanguagePreference } from '@/i18n/language';

const LANGUAGE_KEY = 'dropin.language';
// SecureStore keys may only contain alphanumerics, '.', '-' and '_'.
const GROQ_KEY = 'dropin.groqApiKey';

export async function loadLanguagePreference(): Promise<LanguagePreference> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_KEY);
    return isLanguagePreference(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

export async function saveLanguagePreference(preference: LanguagePreference): Promise<void> {
  await AsyncStorage.setItem(LANGUAGE_KEY, preference);
}

/** The key lives in the Android Keystore / iOS Keychain, never in plain storage. */
export async function loadGroqKey(): Promise<string | null> {
  return SecureStore.getItemAsync(GROQ_KEY);
}

export async function saveGroqKey(key: string): Promise<void> {
  await SecureStore.setItemAsync(GROQ_KEY, key.trim());
}

export async function deleteGroqKey(): Promise<void> {
  await SecureStore.deleteItemAsync(GROQ_KEY);
}
