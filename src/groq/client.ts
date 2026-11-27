/**
 * Minimal Groq client. Groq's API is OpenAI-compatible, so later milestones
 * (speech-to-text, chat with tool calls, text-to-speech) add endpoints here
 * under the same base URL and auth header.
 */
export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

const DEFAULT_TIMEOUT_MS = 10_000;

export type GroqKeyCheck =
  | { ok: true; modelCount: number }
  | { ok: false; reason: 'invalid-key' }
  | { ok: false; reason: 'http'; status: number }
  | { ok: false; reason: 'network' };

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Verifies a key by listing the models it can use. A 401/403 means the key
 * itself is wrong; any other non-2xx is reported as a Groq-side error so the
 * user is not told to replace a good key.
 */
export async function checkGroqKey(
  apiKey: string,
  fetchImpl: Fetch = fetch,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<GroqKeyCheck> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${GROQ_BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
      signal: controller.signal,
    });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, reason: 'invalid-key' };
    }
    if (!response.ok) {
      return { ok: false, reason: 'http', status: response.status };
    }
    const body: unknown = await response.json();
    const data = (body as { data?: unknown } | null)?.data;
    return { ok: true, modelCount: Array.isArray(data) ? data.length : 0 };
  } catch {
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
}
