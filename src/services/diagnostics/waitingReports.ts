// Crash reports waiting on the phone for a connection. Sentry's Android side keeps each one as a file
// in the app's cache: `sentry/<project>/*.envelope`, and `sentry/<project>/outbox/` for the ones made
// while the app was crashing (sentry-android 8.67.0: AndroidOptionsInitializer.getCacheDir,
// EnvelopeCache, SentryOptions.getOutboxPath). The names belong to the SDK, so
// tests/unit/diagnostics/deviceId.test.ts stops an upgrade until they are checked again.
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Deletes the waiting reports, for "Delete account". Only the files: the SDK is running, and it
 * watches the outbox folder and keeps the current visit's state beside them. Best effort, and never
 * throws: the cache is the phone's to clear too.
 */
export async function deleteWaitingReports(): Promise<void> {
  const cache = FileSystem.cacheDirectory;
  if (!cache) return;
  const root = `${cache}sentry/`;
  for (const project of await names(root)) {
    const dir = `${root}${project}/`;
    const reports = (await names(dir)).filter((name) => name.endsWith('.envelope'));
    const outbox = (await names(`${dir}outbox/`)).map((name) => `outbox/${name}`);
    for (const file of [...reports, ...outbox]) {
      try {
        await FileSystem.deleteAsync(dir + file, { idempotent: true });
      } catch {
        // The others still go.
      }
    }
  }
}

/** What a folder holds; nothing when it isn't there or isn't a folder. */
async function names(dir: string): Promise<string[]> {
  try {
    return await FileSystem.readDirectoryAsync(dir);
  } catch {
    return [];
  }
}
