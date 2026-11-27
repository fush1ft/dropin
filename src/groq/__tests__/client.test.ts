import { checkGroqKey, GROQ_BASE_URL } from '../client';

const jsonResponse = (status: number, body: unknown) =>
  ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  }) as Response;

describe('checkGroqKey', () => {
  it('lists models with the trimmed key as a bearer token', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, { data: [{ id: 'a' }, { id: 'b' }] }));

    await expect(checkGroqKey('  gsk_test \n', fetchImpl)).resolves.toEqual({ ok: true, modelCount: 2 });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GROQ_BASE_URL}/models`);
    expect(init.headers).toEqual({ Authorization: 'Bearer gsk_test' });
  });

  it.each([401, 403])('reports HTTP %i as an invalid key', async (status) => {
    const fetchImpl = jest.fn(async () => jsonResponse(status, {}));
    await expect(checkGroqKey('bad', fetchImpl)).resolves.toEqual({ ok: false, reason: 'invalid-key' });
  });

  it('reports other errors as Groq-side, not as a bad key', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(503, {}));
    await expect(checkGroqKey('gsk', fetchImpl)).resolves.toEqual({ ok: false, reason: 'http', status: 503 });
  });

  it('reports a failed request as a network problem', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(checkGroqKey('gsk', fetchImpl)).resolves.toEqual({ ok: false, reason: 'network' });
  });

  it('aborts and reports a network problem when Groq does not answer in time', async () => {
    const fetchImpl = jest.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    await expect(checkGroqKey('gsk', fetchImpl, 10)).resolves.toEqual({ ok: false, reason: 'network' });
  });

  it('tolerates a body without a model list', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, null));
    await expect(checkGroqKey('gsk', fetchImpl)).resolves.toEqual({ ok: true, modelCount: 0 });
  });
});
