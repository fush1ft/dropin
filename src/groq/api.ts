import { GROQ_BASE_URL } from './client';

/**
 * Groq calls used by the assistant. Groq is OpenAI-compatible, so these are
 * the standard /models, /audio/transcriptions and /chat/completions endpoints.
 */

export type GroqErrorKind = 'invalid-key' | 'http' | 'network' | 'timeout';

export class GroqError extends Error {
  constructor(
    readonly kind: GroqErrorKind,
    readonly status?: number,
    detail?: string,
  ) {
    super(detail ?? (status ? `Groq ${kind} (HTTP ${status})` : `Groq ${kind}`));
    this.name = 'GroqError';
  }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type RequestOptions = {
  fetchImpl?: Fetch;
  timeoutMs?: number;
};

export const SPEECH_TO_TEXT_MODEL = 'whisper-large-v3-turbo';

/**
 * Chat models to try, fastest first. Groq's lineup changes, so the model is
 * picked at runtime from what the key can actually use.
 */
export const PREFERRED_CHAT_MODELS = [
  'openai/gpt-oss-20b',
  'llama-3.1-8b-instant',
  'openai/gpt-oss-120b',
  'llama-3.3-70b-versatile',
] as const;

async function request<T>(
  apiKey: string,
  path: string,
  init: RequestInit,
  { fetchImpl = fetch, timeoutMs = 15_000 }: RequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  let response: Response;
  try {
    response = await fetchImpl(`${GROQ_BASE_URL}${path}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${apiKey.trim()}` },
      signal: controller.signal,
    });
  } catch (error) {
    // Keep the platform's message (e.g. "Network request failed") for diagnosis.
    const detail = error instanceof Error ? error.message : undefined;
    throw new GroqError(timedOut ? 'timeout' : 'network', undefined, detail);
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 401 || response.status === 403) throw new GroqError('invalid-key', response.status);
  if (!response.ok) throw new GroqError('http', response.status);
  return (await response.json()) as T;
}

export async function listModels(apiKey: string, options?: RequestOptions): Promise<string[]> {
  const body = await request<{ data?: { id?: unknown }[] }>(apiKey, '/models', { method: 'GET' }, options);
  return (body.data ?? []).map((model) => model.id).filter((id): id is string => typeof id === 'string');
}

/** First preferred model the key can use, else any model that is not speech or guard. */
export function pickChatModel(available: readonly string[]): string | null {
  for (const preferred of PREFERRED_CHAT_MODELS) {
    if (available.includes(preferred)) return preferred;
  }
  return available.find((id) => !/whisper|tts|orpheus|playai|guard/i.test(id)) ?? null;
}

export type AudioFile = { uri: string; name: string; type: string };

/** React Native only uploads local files given as a file:// (or content://) URI. */
export function toUploadUri(pathOrUri: string): string {
  return /^[a-z]+:\/\//i.test(pathOrUri) ? pathOrUri : `file://${pathOrUri.startsWith('/') ? '' : '/'}${pathOrUri}`;
}

export async function transcribe(
  apiKey: string,
  audio: AudioFile,
  language: 'en' | 'cs',
  options?: RequestOptions,
): Promise<string> {
  const form = new FormData();
  // React Native's FormData uploads a local file from a { uri, name, type } object.
  form.append('file', { ...audio, uri: toUploadUri(audio.uri) } as unknown as Blob);
  form.append('model', SPEECH_TO_TEXT_MODEL);
  form.append('language', language);
  form.append('response_format', 'json');
  const body = await request<{ text?: unknown }>(
    apiKey,
    '/audio/transcriptions',
    { method: 'POST', body: form },
    { timeoutMs: 30_000, ...options },
  );
  return typeof body.text === 'string' ? body.text.trim() : '';
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export async function chat(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  options?: RequestOptions,
): Promise<string> {
  const body = await request<{ choices?: { message?: { content?: unknown } }[] }>(
    apiKey,
    '/chat/completions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, temperature: 0.3, max_completion_tokens: 200 }),
    },
    options,
  );
  const content = body.choices?.[0]?.message?.content;
  return typeof content === 'string' ? content.trim() : '';
}
