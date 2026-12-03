// Retry delays (research R6). `attempts` counts sends including the one that just failed.
// Temporary server failures are never blocked; only unclassified errors give up after 5 tries,
// and even then the op is kept (blocked), never discarded.
import type { RetryCategory } from './remote';

const BASE_MS = 5_000;
const NETWORK_MAX_MS = 10_000;
const SERVER_MAX_MS = 300_000;
const UNKNOWN_MAX_ATTEMPTS = 5;
/** No retry is ever scheduled further ahead; a later `next_attempt_at` means the clock moved back. */
export const MAX_RETRY_DELAY_MS = SERVER_MAX_MS;

export function nextRetry(
  category: RetryCategory,
  attempts: number,
  retryAfterMs?: number,
): { delayMs: number } | 'block' {
  if (category === 'network' || category === 'timeout') {
    return { delayMs: attempts <= 1 ? BASE_MS : NETWORK_MAX_MS };
  }
  if (category === 'unknown_error' && attempts >= UNKNOWN_MAX_ATTEMPTS) return 'block';
  if (retryAfterMs !== undefined) return { delayMs: Math.min(retryAfterMs, MAX_RETRY_DELAY_MS) };
  return { delayMs: Math.min(BASE_MS * 2 ** (attempts - 1), SERVER_MAX_MS) };
}
