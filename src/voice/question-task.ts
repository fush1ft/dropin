import { File } from 'expo-file-system';
import { getLocales } from 'expo-localization';
import { AppRegistry } from 'react-native';

import { resolveLanguage } from '@/i18n/language';
import { loadLanguagePreference } from '@/settings/storage';

import { askGroq, getVoiceState, isVoiceBusy, setVoiceState, speak } from './ask';

/**
 * Answers a question the wake word service recorded. It runs as a headless
 * task because Android pauses JS timers and expo-audio's recorder whenever the
 * app is not on screen; a running headless task keeps the timers (and so the
 * Groq timeouts) going.
 */
export async function handleQuestion({ uri }: { uri: string }): Promise<void> {
  if (isVoiceBusy()) return;
  setVoiceState({ phase: 'working' });
  const language = resolveLanguage(
    await loadLanguagePreference(),
    getLocales().map((locale) => locale.languageCode),
  );
  await askGroq(async () => {
    const file = new File(uri);
    const bytes = new Uint8Array(await file.arrayBuffer());
    file.delete();
    return { bytes, name: 'question.wav', type: 'audio/wav' };
  }, language);
  const result = getVoiceState();
  if (result.phase === 'error') await speak(result.message, language);
}

/** Must match QUESTION_TASK in DropinVoiceModule.kt. */
AppRegistry.registerHeadlessTask('DropInQuestion', () => handleQuestion);
