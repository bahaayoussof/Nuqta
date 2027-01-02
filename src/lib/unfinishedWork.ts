/**
 * Work that a restart would cut off halfway (saving the exported sheet). While some is under way no
 * update restarts or reinstalls the app, even when the user has left it from a tab: the next time
 * they leave does it. Kept with no imports, as `backupQueue` is, so the update code can ask without
 * loading what does the work.
 */
let running = 0;

export function workUnfinished(): boolean {
  return running > 0;
}

export async function withUnfinishedWork<T>(work: () => Promise<T>): Promise<T> {
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
  }
}
