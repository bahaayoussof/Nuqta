/** A request that ran past its time limit (see `withTimeout`). */
export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`timed out after ${ms} ms`);
    this.name = 'TimeoutError';
  }
}

/**
 * Runs `run` with a time limit: past it the signal is aborted and this rejects with
 * `TimeoutError`, even when what runs ignores the signal. Read a response's body inside `run` too:
 * a server can send the headers and then go silent.
 *
 * Work whose length nobody can know, such as a file download, calls `restart` each time it moves
 * forward: the limit is then on going silent, not on the whole.
 */
export async function withTimeout<T>(
  ms: number,
  run: (signal: AbortSignal, restart: () => void) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let over = false;
  let start = () => {};
  const limit = new Promise<never>((_, reject) => {
    start = () => {
      clearTimeout(timer);
      // A late sign of life, after the end: no timer is left behind.
      if (over) return;
      timer = setTimeout(() => {
        over = true;
        reject(new TimeoutError(ms));
        controller.abort();
      }, ms);
    };
  });
  start();
  try {
    return await Promise.race([run(controller.signal, start), limit]);
  } finally {
    over = true;
    clearTimeout(timer);
  }
}
