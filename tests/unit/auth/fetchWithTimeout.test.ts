// T015: 15 s request timeout (FR-018) and Retry-After capture for 429.
import { fetchWithTimeout, REQUEST_TIMEOUT_MS } from '@/services/auth/fetchWithTimeout';
import { takeRetryAfterMs } from '@/services/sync/retryAfter';

const realFetch = global.fetch;

/** A fetch that never answers until its signal aborts. */
const hangingFetch = jest.fn(
  (_input: unknown, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () =>
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
      );
    }),
);

afterEach(() => {
  global.fetch = realFetch;
  jest.useRealTimers();
});

test('aborts after 15 s with an AbortError', async () => {
  jest.useFakeTimers();
  global.fetch = hangingFetch as unknown as typeof fetch;
  const pending = fetchWithTimeout('https://example.test');
  jest.advanceTimersByTime(REQUEST_TIMEOUT_MS - 1);
  expect(hangingFetch.mock.calls[0][1]?.signal?.aborted).toBe(false);
  jest.advanceTimersByTime(1);
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
});

test("a caller's own abort signal still aborts", async () => {
  global.fetch = hangingFetch as unknown as typeof fetch;
  const caller = new AbortController();
  const pending = fetchWithTimeout('https://example.test', { signal: caller.signal });
  caller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
});

test('429 notes Retry-After for sync', async () => {
  global.fetch = jest.fn(async () => ({
    status: 429,
    headers: { get: (h: string) => (h === 'Retry-After' ? '3' : null) },
  })) as unknown as typeof fetch;
  await fetchWithTimeout('https://example.test');
  expect(takeRetryAfterMs()).toBe(3000);
  expect(takeRetryAfterMs()).toBeUndefined();
});
