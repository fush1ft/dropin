import * as Speech from 'expo-speech';

import { chat, GroqError, listModels, transcribe } from '@/groq/api';
import { loadGroqKey } from '@/settings/storage';

import { getVoiceState } from '../ask';
import { handleQuestion } from '../question-task';

jest.mock('expo-speech', () => ({ speak: jest.fn() }));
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
  chat: jest.fn(async () => 'Poledne.'),
}));

const speak = Speech.speak as jest.Mock;
const question = { uri: 'file:///cache/question.wav' };

beforeEach(() => jest.clearAllMocks());

// Runs with no screen mounted: everything it needs must come from storage.
describe('question recorded after the wake word', () => {
  it('asks Groq in the app language and speaks the answer', async () => {
    await handleQuestion(question);
    expect(transcribe).toHaveBeenCalledWith('key', expect.objectContaining({ type: 'audio/wav' }), 'cs');
    expect(speak).toHaveBeenCalledWith('Poledne.', { language: 'cs-CZ' });
    expect(getVoiceState()).toMatchObject({ phase: 'done', heard: 'kolik je hodin' });
  });

  it('says out loud what went wrong, since nobody is looking at the screen', async () => {
    (transcribe as jest.Mock).mockRejectedValueOnce(new GroqError('timeout'));
    await handleQuestion(question);
    expect(speak).toHaveBeenCalledWith(expect.stringContaining('Groq neodpověděl včas.'), { language: 'cs-CZ' });

    speak.mockClear();
    (loadGroqKey as jest.Mock).mockResolvedValueOnce(null);
    await handleQuestion(question);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('ignores a second question while one is being answered', async () => {
    await Promise.all([handleQuestion(question), handleQuestion(question)]);
    expect(chat).toHaveBeenCalledTimes(1);
    expect(listModels).toHaveBeenCalledTimes(0); // cached from the first test
  });
});
