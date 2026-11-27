import { chat, GroqError, listModels, pickChatModel, toUploadUri, transcribe } from '../api';
import { GROQ_BASE_URL } from '../client';

const jsonResponse = (status: number, body: unknown) =>
  ({ status, ok: status >= 200 && status < 300, json: async () => body }) as Response;

const callOf = (fetchImpl: jest.Mock) => fetchImpl.mock.calls[0] as [string, RequestInit];

describe('pickChatModel', () => {
  it('takes the first preferred model that is available', () => {
    expect(pickChatModel(['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'])).toBe('llama-3.1-8b-instant');
  });

  it('falls back to any chat model and skips speech and guard models', () => {
    expect(pickChatModel(['whisper-large-v3', 'canopylabs/orpheus-v1-english', 'llama-guard-4', 'new-model'])).toBe(
      'new-model',
    );
    expect(pickChatModel(['whisper-large-v3-turbo'])).toBeNull();
  });
});

describe('listModels', () => {
  it('returns model ids', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, { data: [{ id: 'a' }, { id: 3 }, { id: 'b' }] }));
    await expect(listModels('gsk', { fetchImpl })).resolves.toEqual(['a', 'b']);
  });

  it('maps 401 to an invalid-key error', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(401, {}));
    await expect(listModels('bad', { fetchImpl })).rejects.toMatchObject({ kind: 'invalid-key', status: 401 });
  });
});

describe('chat', () => {
  it('posts the conversation and returns the first answer', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, { choices: [{ message: { content: ' Hi! ' } }] }));

    await expect(chat('gsk', 'm', [{ role: 'user', content: 'Hello' }], { fetchImpl })).resolves.toBe('Hi!');

    const [url, init] = callOf(fetchImpl);
    expect(url).toBe(`${GROQ_BASE_URL}/chat/completions`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer gsk' });
    expect(JSON.parse(init.body as string)).toMatchObject({ model: 'm', messages: [{ role: 'user', content: 'Hello' }] });
  });

  it('reports server errors with the status', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(429, {}));
    const error = await chat('gsk', 'm', [], { fetchImpl }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GroqError);
    expect(error).toMatchObject({ kind: 'http', status: 429 });
  });

  it('distinguishes a timeout from a network failure', async () => {
    const hang = jest.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    await expect(chat('gsk', 'm', [], { fetchImpl: hang, timeoutMs: 10 })).rejects.toMatchObject({ kind: 'timeout' });

    const fail = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(chat('gsk', 'm', [], { fetchImpl: fail })).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('transcribe', () => {
  it('uploads the recording to the Whisper endpoint with the app language', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, { text: ' next song ' }));

    await expect(
      transcribe('gsk', { uri: 'file:///rec.m4a', name: 'rec.m4a', type: 'audio/mp4' }, 'cs', { fetchImpl }),
    ).resolves.toBe('next song');

    const [url, init] = callOf(fetchImpl);
    expect(url).toBe(`${GROQ_BASE_URL}/audio/transcriptions`);
    const form = init.body as FormData;
    expect(form.get('model')).toBe('whisper-large-v3-turbo');
    expect(form.get('language')).toBe('cs');
  });
});

describe('toUploadUri', () => {
  it('adds file:// to bare paths and keeps real URIs', () => {
    expect(toUploadUri('/data/user/0/app/cache/rec.m4a')).toBe('file:///data/user/0/app/cache/rec.m4a');
    expect(toUploadUri('file:///data/rec.m4a')).toBe('file:///data/rec.m4a');
    expect(toUploadUri('content://media/1')).toBe('content://media/1');
  });
});

describe('network errors', () => {
  it('keep the platform message as the error detail', async () => {
    const fail = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(chat('gsk', 'm', [], { fetchImpl: fail })).rejects.toMatchObject({
      kind: 'network',
      message: 'Network request failed',
    });
  });
});
