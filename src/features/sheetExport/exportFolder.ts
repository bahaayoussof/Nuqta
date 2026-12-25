import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The folder the notebook was last exported to (owner, Dec 25): Android keeps the app's access to a
 * folder picked once, so later exports save there without the picker. Erased with the rest of the
 * app's saved state on Delete account.
 */
export const EXPORT_FOLDER_KEY = 'nuqta.exportFolder';

export async function loadExportFolder(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(EXPORT_FOLDER_KEY);
  } catch {
    return null;
  }
}

export async function saveExportFolder(uri: string | null): Promise<void> {
  try {
    if (uri) await AsyncStorage.setItem(EXPORT_FOLDER_KEY, uri);
    else await AsyncStorage.removeItem(EXPORT_FOLDER_KEY);
  } catch {
    // The next export asks for a folder again.
  }
}

/**
 * The folder's own name from its address: `…/tree/primary%3ADocuments%2FNuqta` → `Nuqta`; `null`
 * when the address doesn't say (a cloud folder, for one).
 */
export function folderName(uri: string): string | null {
  const segment = uri.split('/').pop() ?? '';
  let path: string;
  try {
    path = decodeURIComponent(segment);
  } catch {
    return null;
  }
  // The part after the volume (`primary:`, `home:`): empty for a volume's top folder.
  const inside = path.includes(':') ? path.slice(path.indexOf(':') + 1) : path;
  return inside.split('/').filter(Boolean).pop() ?? null;
}

/** The saved file's own name from its address (the phone adds " (1)" to a name that's taken). */
export function savedFileName(uri: string, asked: string): string {
  try {
    const name =
      decodeURIComponent(uri.split('/').pop() ?? '')
        .split(/[:/]/)
        .pop() ?? '';
    return name.endsWith('.xlsx') ? name : asked;
  } catch {
    return asked;
  }
}
