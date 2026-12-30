import * as Speech from 'expo-speech';

import { chat, GroqError, listModels, transcribe } from '@/groq/api';
import { loadGroqKey } from '@/settings/storage';

import DropinMedia from '../../../modules/dropin-media/src/DropinMediaModule';

import { getVoiceState } from '../ask';
import { handleQuestion } from '../question-task';

jest.mock('expo-speech', () => ({ speak: jest.fn((_text, options) => options.onDone()) }));
jest.mock('../../../modules/dropin-media/src/DropinMediaModule', () => ({
  __esModule: true,
  default: { sendMediaKey: jest.fn(async () => undefined) },
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'cs' }] }));
jest.mock('expo-file-system', () => ({
  File: class {
    arrayBuffer = async () => new ArrayBuffer(4);
    delete = () => undefined;
  },
}));
jest.mock('@/settings/storage', () => ({
  loadGroqKey: jest.fn(async () => 'key'),
  loadLanguagePreference: async () => 'system',
}));
jest.mock('@/groq/api', () => ({
  ...jest.requireActual('@/groq/api'),
  transcribe: jest.fn(async () => 'kolik je hodin'),
  listModels: jest.fn(async () => ['openai/gpt-oss-20b']),
  chat: jest.fn(async () => ({ content: 'Poledne.', toolCalls: [] })),
}));

const speak = Speech.speak as jest.Mock;
const question = { uri: 'file:///cache/question.wav' };

beforeEach(() => jest.clearAllMocks());

// Runs with no screen mounted: everything it needs must come from storage.
describe('question recorded after the wake word', () => {
  it('asks Groq in the app language and speaks the answer', async () => {
    await handleQuestion(question);
    expect(transcribe).toHaveBeenCalledWith('key', expect.objectContaining({ type: 'audio/wav' }), 'cs');
    expect(speak).toHaveBeenCalledWith('Poledne.', expect.objectContaining({ language: 'cs-CZ' }));
    expect(getVoiceState()).toMatchObject({ phase: 'done', heard: 'kolik je hodin' });
  });

  it('says out loud what went wrong, since nobody is looking at the screen', async () => {
    (transcribe as jest.Mock).mockRejectedValueOnce(new GroqError('timeout'));
    await handleQuestion(question);
    expect(speak).toHaveBeenCalledWith(expect.stringContaining('Groq neodpověděl včas.'), expect.objectContaining({ language: 'cs-CZ' }));

    speak.mockClear();
    (loadGroqKey as jest.Mock).mockResolvedValueOnce(null);
    await handleQuestion(question);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('controls the music without talking over it', async () => {
    (chat as jest.Mock).mockResolvedValueOnce({
      content: '',
      toolCalls: [{ name: 'control_music', args: { action: 'next' } }],
    });
    await handleQuestion(question);
    expect(DropinMedia.sendMediaKey).toHaveBeenCalledTimes(1);
    expect(DropinMedia.sendMediaKey).toHaveBeenCalledWith('next');
    expect(speak).not.toHaveBeenCalled();
    expect(getVoiceState()).toMatchObject({ phase: 'done', answer: 'Další písnička' });
  });

  it.each([
    ['an unknown action', [{ name: 'control_music', args: { action: 'explode' } }]],
    ['unreadable arguments', [{ name: 'control_music', args: null }]],
    ['no answer at all', []],
  ])('says it did not understand when the model returns %s', async (_case, toolCalls) => {
    (chat as jest.Mock).mockResolvedValueOnce({ content: '', toolCalls });
    await handleQuestion(question);
    expect(DropinMedia.sendMediaKey).not.toHaveBeenCalled();
    expect(speak).toHaveBeenCalledWith('Nerozuměl jsem, zkus to znovu.', expect.anything());
  });

  // The native side keeps the music quiet until the task ends.
  it('finishes only after the answer has been spoken', async () => {
    let finishSpeaking = () => {};
    speak.mockImplementationOnce((_text, options) => {
      finishSpeaking = options.onDone;
    });
    let finished = false;
    const task = handleQuestion(question).then(() => {
      finished = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(speak).toHaveBeenCalled();
    expect(finished).toBe(false);
    finishSpeaking();
    await task;
  });

  it('ignores a second question while one is being answered', async () => {
    await Promise.all([handleQuestion(question), handleQuestion(question)]);
    expect(chat).toHaveBeenCalledTimes(1);
    expect(listModels).toHaveBeenCalledTimes(0); // cached from the first test
  });
});
