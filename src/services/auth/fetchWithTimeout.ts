// FR-018 (004): every Supabase request is aborted after 15 s. postgrest-js turns the rejected
// fetch into `status: 0` with an `AbortError` message, which sync classifies as `timeout`.
// A 429's `Retry-After` is noted for sync because postgrest results carry no headers.
import { noteRetryAfter } from '@/services/sync/retryAfter';

export const REQUEST_TIMEOUT_MS = 15_000;

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  // Keep a caller's own abort signal working.
  if (init.signal?.aborted) controller.abort();
  init.signal?.addEventListener('abort', () => controller.abort(), { once: true });
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    if (response.status === 429) noteRetryAfter(response.headers.get('Retry-After'));
    return response;
  } finally {
    clearTimeout(timer);
  }
}
