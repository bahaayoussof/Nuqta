// One backup operation at a time (backupService): an automatic backup never runs inside a restore
// or merge. Kept in its own module, with no imports, so the update screens can wait for it without
// loading the backup service.

let queue: Promise<unknown> = Promise.resolve();

/** Runs `fn` after every backup operation queued before it. */
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn);
  queue = next.catch(() => undefined);
  return next;
}

/**
 * Resolves once no backup operation is running or queued (never rejects). It first lets the
 * current event finish: the app going to the background reaches several listeners in one turn,
 * and the automatic backup's listener may come after the caller's. A restart for an update or
 * an APK install waits for this, so it never cuts a backup off halfway (review Dec 23, item 5).
 */
export async function backupsSettled(): Promise<void> {
  await null;
  let current: Promise<unknown>;
  do {
    current = queue;
    await current;
  } while (current !== queue);
}
