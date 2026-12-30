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

/** A recording already read into memory (Groq caps speech-to-text uploads well above a voice command). */
export type AudioFile = { bytes: Uint8Array; name: string; type: string };

/** Turns a bare path into a file:// URI; real URIs are left alone. */
export function toFileUri(pathOrUri: string): string {
  return /^[a-z]+:\/\//i.test(pathOrUri) ? pathOrUri : `file://${pathOrUri.startsWith('/') ? '' : '/'}${pathOrUri}`;
}

/**
 * Builds a multipart/form-data body by hand. Expo SDK 58 replaces the global
 * fetch with expo/fetch, which rejects React Native's `{ uri, name, type }`
 * FormData parts ("Unsupported FormDataPart implementation"), so the upload is
 * sent as plain bytes instead.
 */
export function buildMultipart(
  fields: Record<string, string>,
  file: AudioFile & { field: string },
  boundary: string,
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(encoder.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  parts.push(
    encoder.encode(
      `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.name}"\r\n` +
        `Content-Type: ${file.type}\r\n\r\n`,
    ),
  );
  parts.push(file.bytes);
  parts.push(encoder.encode(`\r\n--${boundary}--\r\n`));

  const body = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    body.set(part, offset);
    offset += part.length;
  }
  return body;
}

export async function transcribe(
  apiKey: string,
  audio: AudioFile,
  language: 'en' | 'cs',
  options?: RequestOptions,
): Promise<string> {
  const boundary = `----DropInBoundary${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const multipart = buildMultipart(
    { model: SPEECH_TO_TEXT_MODEL, language, response_format: 'json' },
    { ...audio, field: 'file' },
    boundary,
  );
  const body = await request<{ text?: unknown }>(
    apiKey,
    '/audio/transcriptions',
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
      body: multipart,
    },
    { timeoutMs: 30_000, ...options },
  );
  return typeof body.text === 'string' ? body.text.trim() : '';
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type Tool = { name: string; description: string; parameters: object };

/** `args` is whatever JSON the model wrote (null if unreadable): check it before use. */
export type ToolCall = { name: string; args: unknown };

export type ChatReply = { content: string; toolCalls: ToolCall[] };

function parseJson(text: string | undefined): unknown {
  try {
    return JSON.parse(text ?? '');
  } catch {
    return null;
  }
}

export async function chat(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  { tools, ...options }: RequestOptions & { tools?: Tool[] } = {},
): Promise<ChatReply> {
  type Message = { content?: unknown; tool_calls?: { function?: { name?: string; arguments?: string } }[] };
  const body = await request<{ choices?: { message?: Message }[] }>(
    apiKey,
    '/chat/completions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.3,
        max_completion_tokens: 200,
        // Reasoning counts towards the token limit; other models answer 400 to "low".
        reasoning_effort: model.startsWith('openai/gpt-oss') ? 'low' : undefined,
        tools: tools?.map((tool) => ({ type: 'function', function: tool })),
      }),
    },
    options,
  );
  const message = body.choices?.[0]?.message;
  return {
    content: typeof message?.content === 'string' ? message.content.trim() : '',
    toolCalls: (message?.tool_calls ?? []).map((call) => ({
      name: call.function?.name ?? '',
      args: parseJson(call.function?.arguments),
    })),
  };
}
