import * as FileSystem from 'expo-file-system/legacy';

/**
 * The image picker copies each picked photo into the app's cache and never deletes it (spec 022
 * Finding 6). Only those copies are deleted here: a URI outside that folder is left alone.
 */
export function isPickedCopy(uri: string): boolean {
  const cache = FileSystem.cacheDirectory;
  return !!cache && uri.startsWith(`${cache}ImagePicker/`);
}

/** Deletes the app's copies of these photos. Best effort: the cache is the phone's to clear too. */
export function deletePickedCopies(uris: readonly string[]): void {
  for (const uri of new Set(uris)) {
    if (!isPickedCopy(uri)) continue;
    void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  }
}
