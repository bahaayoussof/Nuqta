// T016: retry delays per category (research R6, contracts/sync-protocol.md §Error classification).
// `attempts` = sends so far, including the one that just failed.
import { nextRetry } from '@/services/sync/backoff';

test('network / timeout: 5 s, then 10 s', () => {
  for (const c of ['network', 'timeout'] as const) {
    expect(nextRetry(c, 1)).toEqual({ delayMs: 5_000 });
    expect(nextRetry(c, 2)).toEqual({ delayMs: 10_000 });
    expect(nextRetry(c, 50)).toEqual({ delayMs: 10_000 });
  }
});

test('server_error: 5 s · 2ⁿ capped at 300 s and never blocked', () => {
  expect(nextRetry('server_error', 1)).toEqual({ delayMs: 5_000 });
  expect(nextRetry('server_error', 2)).toEqual({ delayMs: 10_000 });
  expect(nextRetry('server_error', 4)).toEqual({ delayMs: 40_000 });
  expect(nextRetry('server_error', 7)).toEqual({ delayMs: 300_000 });
  for (let n = 1; n <= 20; n++) expect(nextRetry('server_error', n)).not.toBe('block');
});

test('Retry-After is honored', () => {
  expect(nextRetry('rate_limited', 1, 42_000)).toEqual({ delayMs: 42_000 });
  // Never further ahead than MAX_RETRY_DELAY_MS (later times are treated as clock skew).
  expect(nextRetry('rate_limited', 1, 7_200_000)).toEqual({ delayMs: 300_000 });
  expect(nextRetry('rate_limited', 3)).toEqual({ delayMs: 20_000 });
});

test('unknown_error: server backoff, blocked after 5 attempts', () => {
  for (let n = 1; n < 5; n++) expect(nextRetry('unknown_error', n)).toHaveProperty('delayMs');
  expect(nextRetry('unknown_error', 5)).toBe('block');
});
