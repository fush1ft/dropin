import { buildMultipart, chat, GroqError, listModels, pickChatModel, toFileUri, transcribe } from '../api';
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

    await expect(chat('gsk', 'm', [{ role: 'user', content: 'Hello' }], { fetchImpl })).resolves.toEqual({
      content: 'Hi!',
      toolCalls: [],
    });

    const [url, init] = callOf(fetchImpl);
    expect(url).toBe(`${GROQ_BASE_URL}/chat/completions`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer gsk' });
    expect(JSON.parse(init.body as string)).toMatchObject({ model: 'm', messages: [{ role: 'user', content: 'Hello' }] });
  });

  it('offers tools and returns the calls the model made', async () => {
    const call = (name: string, args: string) => ({ id: 'x', type: 'function', function: { name, arguments: args } });
    const message = { content: null, tool_calls: [call('control_music', '{"action":"next"}'), call('broken', '{')] };
    const fetchImpl = jest.fn(async () => jsonResponse(200, { choices: [{ message }] }));
    const tools = [{ name: 'control_music', description: 'd', parameters: { type: 'object' } }];

    await expect(chat('gsk', 'm', [], { fetchImpl, tools })).resolves.toEqual({
      content: '',
      toolCalls: [
        { name: 'control_music', args: { action: 'next' } },
        { name: 'broken', args: null },
      ],
    });
    expect(JSON.parse(callOf(fetchImpl)[1].body as string).tools).toEqual([{ type: 'function', function: tools[0] }]);
  });

  it('keeps gpt-oss reasoning short, and only gpt-oss, since other models reject the setting', async () => {
    const effort = async (model: string) => {
      const fetchImpl = jest.fn(async () => jsonResponse(200, {}));
      await chat('gsk', model, [], { fetchImpl });
      return JSON.parse(callOf(fetchImpl)[1].body as string).reasoning_effort;
    };
    await expect(effort('openai/gpt-oss-20b')).resolves.toBe('low');
    await expect(effort('llama-3.1-8b-instant')).resolves.toBeUndefined();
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

describe('buildMultipart', () => {
  it('encodes text fields and the file exactly as multipart/form-data', () => {
    const body = buildMultipart(
      { model: 'whisper', language: 'cs' },
      { field: 'file', name: 'q.m4a', type: 'audio/mp4', bytes: new Uint8Array([0, 255, 10]) },
      'B',
    );
    const head = new TextEncoder().encode(
      '--B\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper\r\n' +
        '--B\r\nContent-Disposition: form-data; name="language"\r\n\r\ncs\r\n' +
        '--B\r\nContent-Disposition: form-data; name="file"; filename="q.m4a"\r\nContent-Type: audio/mp4\r\n\r\n',
    );
    const tail = new TextEncoder().encode('\r\n--B--\r\n');
    expect(Array.from(body)).toEqual([...head, 0, 255, 10, ...tail]);
  });
});

describe('transcribe', () => {
  it('posts the recording bytes as multipart with the app language', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, { text: ' next song ' }));

    await expect(
      transcribe('gsk', { bytes: new Uint8Array([1, 2, 3]), name: 'rec.m4a', type: 'audio/mp4' }, 'cs', { fetchImpl }),
    ).resolves.toBe('next song');

    const [url, init] = callOf(fetchImpl);
    expect(url).toBe(`${GROQ_BASE_URL}/audio/transcriptions`);
    const contentType = (init.headers as Record<string, string>)['Content-Type'];
    const boundary = /^multipart\/form-data; boundary=(.+)$/.exec(contentType)?.[1];
    expect(boundary).toBeTruthy();
    const text = new TextDecoder().decode(init.body as Uint8Array);
    expect(text.startsWith(`--${boundary}\r\n`)).toBe(true);
    expect(text).toContain('name="model"\r\n\r\nwhisper-large-v3-turbo\r\n');
    expect(text).toContain('name="language"\r\n\r\ncs\r\n');
    expect(text).toContain('name="file"; filename="rec.m4a"\r\nContent-Type: audio/mp4');
    expect(text.endsWith(`--${boundary}--\r\n`)).toBe(true);
  });
});

describe('toFileUri', () => {
  it('adds file:// to bare paths and keeps real URIs', () => {
    expect(toFileUri('/data/user/0/app/cache/rec.m4a')).toBe('file:///data/user/0/app/cache/rec.m4a');
    expect(toFileUri('file:///data/rec.m4a')).toBe('file:///data/rec.m4a');
    expect(toFileUri('content://media/1')).toBe('content://media/1');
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
