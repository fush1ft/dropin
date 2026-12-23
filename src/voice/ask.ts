import * as Speech from 'expo-speech';

import { chat, GroqError, listModels, pickChatModel, transcribe, type AudioFile } from '@/groq/api';
import { stringsFor, type Language } from '@/i18n/language';
import { format, type StringKey } from '@/i18n/strings';
import { loadGroqKey } from '@/settings/storage';

export type VoiceState =
  | { phase: 'idle' }
  | { phase: 'recording'; secondsLeft: number }
  | { phase: 'working' }
  | { phase: 'done'; heard: string; answer: string; sttMs: number; chatMs: number; model: string }
  | { phase: 'error'; message: string };

// Module state, not React state: questions are also answered with the screen off.
let state: VoiceState = { phase: 'idle' };
let chatModel: string | null = null;
const listeners = new Set<() => void>();

export const getVoiceState = () => state;

export function setVoiceState(next: VoiceState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function subscribeVoiceState(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const isVoiceBusy = () => state.phase === 'recording' || state.phase === 'working';

export function speak(text: string, language: Language) {
  Speech.speak(text, { language: language === 'cs' ? 'cs-CZ' : 'en-US' });
}

export function describeError(error: unknown, language: Language): string {
  const strings = stringsFor(language);
  if (error instanceof GroqError) {
    if (error.kind === 'invalid-key') return strings.groqInvalidKey;
    if (error.kind === 'http') return format(strings.groqHttp, { status: error.status ?? 0 });
    if (error.kind === 'timeout') return strings.groqTimeout;
    return error.message && error.message !== 'Groq network'
      ? format(strings.groqNetworkDetail, { detail: error.message })
      : strings.groqNetwork;
  }
  return error instanceof Error ? error.message : String(error);
}

/** Recording → Groq speech-to-text → assistant → spoken answer. Failures end up in the voice state. */
export async function askGroq(readAudio: () => Promise<AudioFile>, language: Language): Promise<void> {
  const strings = stringsFor(language);
  let stage: StringKey = 'labStageRecording';
  setVoiceState({ phase: 'working' });
  try {
    const key = await loadGroqKey();
    if (!key) {
      setVoiceState({ phase: 'error', message: strings.labVoiceNoKey });
      return;
    }
    const audio = await readAudio();

    stage = 'labStageStt';
    const sttStart = Date.now();
    const heard = await transcribe(key, audio, language);
    const sttMs = Date.now() - sttStart;

    stage = 'labStageModels';
    chatModel ??= pickChatModel(await listModels(key));
    if (!chatModel) {
      setVoiceState({ phase: 'error', message: strings.labVoiceNoModel });
      return;
    }

    stage = 'labStageChat';
    const chatStart = Date.now();
    const answer = await chat(key, chatModel, [
      { role: 'system', content: strings.assistantSystemPrompt },
      { role: 'user', content: heard || '…' },
    ]);
    setVoiceState({ phase: 'done', heard, answer, sttMs, chatMs: Date.now() - chatStart, model: chatModel });
    if (answer) speak(answer, language);
  } catch (error) {
    setVoiceState({
      phase: 'error',
      message: format(strings.labVoiceFailedAt, { stage: strings[stage], reason: describeError(error, language) }),
    });
  }
}
