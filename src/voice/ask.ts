import * as Speech from 'expo-speech';

import DropinMedia from '../../modules/dropin-media/src/DropinMediaModule';
import {
  chat,
  GroqError,
  listModels,
  pickChatModel,
  transcribe,
  type AudioFile,
  type Tool,
  type ToolCall,
} from '@/groq/api';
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

/** Resolves when the speech ends, however it ends. */
export function speak(text: string, language: Language): Promise<void> {
  return new Promise((resolve) => {
    const done = () => resolve();
    Speech.speak(text, {
      language: language === 'cs' ? 'cs-CZ' : 'en-US',
      onDone: done,
      onStopped: done,
      onError: done,
    });
  });
}

/** Actions the assistant can take, with the label shown afterwards. */
const MUSIC_ACTIONS = {
  next: 'labMusicNext',
  previous: 'labMusicPrevious',
  play: 'labMusicPlayPause',
  pause: 'labMusicPlayPause',
} as const satisfies Record<string, StringKey>;

type MusicAction = keyof typeof MUSIC_ACTIONS;

const MUSIC_TOOL: Tool = {
  name: 'control_music',
  description: 'Controls the music playing on the phone: next song, previous song, play (resume) or pause (stop).',
  parameters: {
    type: 'object',
    properties: { action: { type: 'string', enum: Object.keys(MUSIC_ACTIONS) } },
    required: ['action'],
  },
};

function musicActionFrom(toolCalls: ToolCall[]): MusicAction | undefined {
  const call = toolCalls.find(({ name }) => name === MUSIC_TOOL.name);
  const action = (call?.args as { action?: unknown } | null | undefined)?.action;
  return typeof action === 'string' && Object.hasOwn(MUSIC_ACTIONS, action) ? (action as MusicAction) : undefined;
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

/** Recording → Groq speech-to-text → assistant → music control or a spoken answer. Failures end up in the voice state. */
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
    const reply = await chat(
      key,
      chatModel,
      [
        { role: 'system', content: strings.assistantSystemPrompt },
        { role: 'user', content: heard || '…' },
      ],
      { tools: [MUSIC_TOOL] },
    );
    const timings = { sttMs, chatMs: Date.now() - chatStart, model: chatModel };

    const action = musicActionFrom(reply.toolCalls);
    if (action) {
      stage = 'labStageMusic';
      await DropinMedia.sendMediaKey(action);
      // Not spoken: the music itself is the answer.
      setVoiceState({ phase: 'done', heard, answer: strings[MUSIC_ACTIONS[action]], ...timings });
    } else if (reply.content) {
      setVoiceState({ phase: 'done', heard, answer: reply.content, ...timings });
      await speak(reply.content, language);
    } else {
      setVoiceState({ phase: 'error', message: strings.voiceNotUnderstood });
    }
  } catch (error) {
    setVoiceState({
      phase: 'error',
      message: format(strings.labVoiceFailedAt, { stage: strings[stage], reason: describeError(error, language) }),
    });
  }
}
