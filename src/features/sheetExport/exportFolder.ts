import AsyncStorage from '@react-native-async-storage/async-storage';

import { NuqtaFolderName } from '../../../modules/folder-name';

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

/** The last useful part of a content address: after `document/` when there is one, else the last. */
function lastPart(uri: string): string {
  // Android's Directory.uri ends with "/" (phone test, Dec 25), and a tree address can carry the
  // folder's own document after `/document/`.
  const parts = uri.replace(/\/+$/, '').split('/');
  const at = parts.lastIndexOf('document');
  return (at >= 0 && at < parts.length - 1 ? parts[at + 1] : parts[parts.length - 1]) ?? '';
}

/** The name Android shows for the folder; `null` when it gives none. */
function androidName(uri: string): string | null {
  try {
    return NuqtaFolderName?.displayName(uri)?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * The folder's name from its address: `…/tree/primary%3ADocuments%2FNuqta/` → `Nuqta`. A folder
 * the Downloads app numbers gives its number (`msd%3A2164` → `2164`); `null` for a volume's top
 * folder.
 */
function addressName(uri: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(lastPart(uri));
  } catch {
    return null;
  }
  // The part after the volume (`primary:`, `home:`): empty for a volume's top folder.
  const inside = path.includes(':') ? path.slice(path.indexOf(':') + 1) : path;
  return inside.split('/').filter(Boolean).pop() ?? null;
}

/**
 * The folder's own name as Android gives it, else what its address says (Zaki, Dec 31: "the
 * folder's name, or whatever comes back").
 */
export function folderName(uri: string): string | null {
  return androidName(uri) ?? addressName(uri);
}

/** The saved file's own name from its address (the phone adds " (1)" to a name that's taken). */
export function savedFileName(uri: string, asked: string): string {
  return readableFileName(uri, /\.xlsx$/i) ?? asked;
}

/**
 * A picked file's name from its address, when the address holds it (`primary:Download/x.csv`);
 * `null` for an address that only numbers the file (`msf:2247`, shown as "document:2247").
 */
export function readableFileName(uri: string, ends: RegExp = /\.(csv|xlsx|txt)$/i): string | null {
  try {
    const name = decodeURIComponent(lastPart(uri)).split(/[:/]/).pop() ?? '';
    return ends.test(name) ? name : null;
  } catch {
    return null;
  }
}

/**
 * A file name to show in an Arabic line: the date, " (1)" and ".xlsx" kept left to right, so that
 * "دفتر النقطة 2026-12-25.xlsx" doesn't read "xlsx.25-12-2026" (phone test, Dec 25). On screen only;
 * the saved name and what a screen reader says stay as they are.
 */
export function displayFileName(name: string): string {
  if (!/[\u0600-\u06FF]/.test(name)) return name;
  const tail = name.match(/\.?[0-9A-Za-z(][^\u0600-\u06FF]*$/);
  if (!tail || tail.index === undefined) return name;
  return `${name.slice(0, tail.index)}\u2066${tail[0]}\u2069`;
}

/**
 * A line that names a folder, as it shows on screen (Zaki, Dec 25: the folder's name comes last,
 * at the left end in Arabic). The name is isolated (FSI … PDI), so "Nuqta (1)", "2026" or an
 * Arabic name in English keeps its own order and stays where the sentence puts it; the line starts
 * with a mark in the app's direction, so a name at its start can't turn the whole line around.
 * On screen only: never in a file name or a saved value.
 */
export function folderLine(
  say: (folder: string) => string,
  folder: string,
  language: 'ar' | 'en',
): string {
  const mark = language === 'ar' ? '\u200F' : '\u200E';
  return `${mark}${say(`\u2068${folder}\u2069`)}`;
}
