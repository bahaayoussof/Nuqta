import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';

import {
  folderName,
  loadExportFolder,
  saveExportFolder,
  savedFileName,
} from '@/features/sheetExport/exportFolder';
import {
  buildNotebook,
  type ExportLanguage,
  type ExportOccasion,
  type ExportPerson,
  type ExportTransaction,
  exportFileName,
  XLSX_MIME,
} from '@/features/sheetExport/notebookExport';
import { withSystemScreen } from '@/lib/systemScreen';
import { withUnfinishedWork } from '@/lib/unfinishedWork';
import { openLocalStore } from '@/services/db/localStore';
import { LocalStoreError } from '@/services/db/db';
import { errorChain, reportError } from '@/services/diagnostics/sentry';

import { SHARE_DIR } from './shareDir';

/**
 * Settings → Your notebook as a sheet → Export (owner, Dec 25, version 2 of export-flow.png): no
 * screen of its own. The first export asks for a folder (Android's own picker, so no storage
 * permission) and remembers it; later ones save there straight away. A folder that's gone or no
 * longer allowed opens the picker again. The file can then be opened, or shared from a copy in the
 * app's cache (the share sheet takes only the app's own files).
 */

/** `storage_full`: the phone has no room for the file. */
export type SheetExportErrorCategory = 'read_failed' | 'write_failed' | 'storage_full';

export class SheetExportError extends Error {
  readonly category: SheetExportErrorCategory;
  /** The folder the save failed in, when its address tells its name. */
  readonly folder: string | null;
  /** That folder's address, so "Try again" can save there again without the folder screen. */
  readonly folderUri: string | null;

  constructor(
    category: SheetExportErrorCategory,
    cause?: unknown,
    folder: string | null = null,
    folderUri: string | null = null,
  ) {
    super(category, { cause });
    this.name = 'SheetExportError';
    this.category = category;
    this.folder = folder;
    this.folderUri = folderUri;
  }
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Whether the export would hold anything. */
export async function hasExportData(): Promise<boolean> {
  return (await openLocalStore()).hasRecords();
}

/** What the export holds, read from the local store (active records only). */
export async function readExportData(): Promise<{
  persons: ExportPerson[];
  transactions: ExportTransaction[];
  occasions: ExportOccasion[];
}> {
  const store = await openLocalStore();
  const [persons, transactions, occasions] = await Promise.all([
    store.list('person'),
    store.listTransactionsWithNames(),
    store.list('occasion'),
  ]);
  return {
    persons: persons.map((p) => ({
      id: p.id,
      name: str(p.name) ?? '',
      phone: str(p.phone),
      relationship: str(p.relationship),
      notes: str(p.notes),
    })),
    transactions: transactions.map((t) => ({
      id: t.id,
      person_id: str(t.person_id) ?? '',
      person_name: t.person_name,
      occasion_id: str(t.occasion_id),
      occasion_title: t.occasion_title,
      direction: t.direction === 'PAID' ? 'PAID' : 'RECEIVED',
      amount_minor: Number(t.amount_minor),
      transaction_date: str(t.transaction_date) ?? '',
      note: str(t.note),
      created_at: t.created_at,
    })),
    occasions: occasions.map((o) => ({
      id: o.id,
      title: str(o.title) ?? '',
      date: str(o.occasion_date),
      notes: str(o.notes),
      created_at: o.created_at,
    })),
  };
}

/** The folder picker closed without a folder (expo-file-system rejects instead of resolving). */
function isPickerCancel(e: unknown): boolean {
  const err = e as { code?: unknown; message?: unknown } | null;
  return (
    err?.code === 'ERR_PICKER_CANCELLED' ||
    (typeof err?.message === 'string' && /picker was cancel/i.test(err.message))
  );
}

export interface SavedExport {
  status: 'saved';
  /** The name the phone gave the file. */
  fileName: string;
  /** The folder's name, when its address tells it. */
  folder: string | null;
  /** The saved file's address, for opening it. */
  uri: string;
  /** The file's bytes, for the copy a share sends. */
  bytes: Uint8Array;
  people: number;
  transactions: number;
}

export type SheetExportOutcome = SavedExport | { status: 'canceled' };

/** What the export is doing now, for the sheet's three lines (Zaki, Dec 25, look 2). */
export type ExportStage = 'read' | 'build' | 'write';
type OnStage = (stage: ExportStage, folder?: string | null) => void;

async function notebookBytes(language: ExportLanguage, onStage: OnStage) {
  try {
    onStage('read');
    const { persons, transactions, occasions } = await readExportData();
    onStage('build');
    const notebook = buildNotebook(persons, transactions, language, occasions);
    // The writer (and its zip code) loads only here, never while the app opens.
    const { buildWorkbook } =
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('@/features/sheetExport/xlsxWriter') as typeof import('@/features/sheetExport/xlsxWriter');
    return {
      bytes: buildWorkbook(notebook.sheets, notebook.options),
      people: notebook.people,
      transactions: notebook.transactions,
    };
  } catch (e) {
    if (!(e instanceof LocalStoreError && e.category === 'storage_full')) {
      reportExportFault('read', e);
    }
    throw new SheetExportError('read_failed', e);
  }
}

/** No room for the file: Android says so, or has less room left than the file needs. */
function isStorageFull(e: unknown, bytes: Uint8Array): boolean {
  if (/ENOSPC|EDQUOT|no space left/i.test(errorChain(e))) return true;
  try {
    return Paths.availableDiskSpace < bytes.length;
  } catch {
    return false;
  }
}

/** Whether a folder picked earlier is still there and still allowed. */
function folderStillThere(uri: string): boolean {
  try {
    return new Directory(uri).exists;
  } catch {
    return false;
  }
}

/** Whether a save failed because the folder is gone, or the app may no longer write in it. */
function isFolderLost(uri: string, e: unknown): boolean {
  return (
    /missing '?\w+'? permission|permission denial|EACCES|EPERM/i.test(errorChain(e)) ||
    !folderStillThere(uri)
  );
}

/**
 * Tells Sentry of a failure nobody expects. Android's own message can hold the file's and the
 * folder's name, and a programming error's can hold a record, so neither goes: only the step, the
 * kinds of error named in it, and where in the app's code it happened.
 */
function reportExportFault(step: 'read' | 'pick' | 'write', e: unknown): void {
  const kinds = [
    e instanceof LocalStoreError ? e.message : e instanceof Error ? e.name : typeof e,
    ...(`${String((e as { code?: unknown } | null)?.code)} ${errorChain(e)}`.match(
      /\b(?:ERR|SQLITE)_[A-Z_]+\b|\b(?:ENOENT|EIO|EROFS|EINVAL|EBADF|EPIPE|ENAMETOOLONG)\b|\b(?:java|android|expo)\.[a-zA-Z.]*(?:Exception|Error)\b/g,
    ) ?? []),
  ];
  const fault = new Error(`sheet export: ${step} failed (${[...new Set(kinds)].join(', ')})`);
  const at = e instanceof Error ? e.stack?.split('\n').filter((l) => /^\s*at /.test(l)) : null;
  if (at?.length) fault.stack = [`Error: ${fault.message}`, ...at].join('\n');
  reportError('sheet-export', fault);
}

async function writeInto(folderUri: string, name: string, bytes: Uint8Array) {
  // A new file every time: the phone adds " (1)" to a taken name, so an earlier export stays.
  const file = new Directory(folderUri).createFile(name, XLSX_MIME);
  try {
    await file.write(bytes);
  } catch (e) {
    // The file was made before it was filled: don't leave it behind empty or cut short.
    try {
      file.delete();
    } catch {
      // The folder went away, or the phone keeps the file: the save failed either way.
    }
    throw e;
  }
  return file.uri;
}

/** Reads the notebook and saves it in this folder, which is remembered once the save works. */
async function saveIn(
  folderUri: string,
  name: string,
  language: ExportLanguage,
  onStage: OnStage,
): Promise<SavedExport> {
  const data = await notebookBytes(language, onStage);
  const folder = folderName(folderUri);
  onStage('write', folder);
  let uri: string;
  try {
    uri = await writeInto(folderUri, name, data.bytes);
  } catch (e) {
    if (isStorageFull(e, data.bytes)) {
      throw new SheetExportError('storage_full', e, folder, folderUri);
    }
    if (!isFolderLost(folderUri, e)) reportExportFault('write', e);
    throw new SheetExportError('write_failed', e, folder, folderUri);
  }
  await saveExportFolder(folderUri);
  return { status: 'saved', fileName: savedFileName(uri, name), folder, uri, ...data };
}

/**
 * Saves the notebook as `دفتر النقطة 2026-12-25.xlsx` (or its English name) in the remembered
 * folder, or in one the user picks now (`pick`, "Change folder", or no folder yet). Nothing is
 * read until there is a folder, so the file holds what's in Nuqta at that moment.
 * `into`: "Try again" after a failed save (Zaki, Dec 25): the same folder again, no folder screen,
 * remembered once it works; a folder that is gone or no longer allowed opens the folder screen.
 * While it runs no update restarts the app, even if the user leaves it: that cut the save off.
 */
export function exportNotebook(
  ...how: Parameters<typeof saveNotebook>
): Promise<SheetExportOutcome> {
  return withUnfinishedWork(() => saveNotebook(...how));
}

async function saveNotebook(
  language: ExportLanguage,
  today: string,
  {
    pick = false,
    into,
    onStage = () => undefined,
  }: { pick?: boolean; into?: string; onStage?: OnStage } = {},
): Promise<SheetExportOutcome> {
  const asked = exportFileName(language, today);
  const remembered = await loadExportFolder();

  if (into && !pick && folderStillThere(into)) return saveIn(into, asked, language, onStage);

  let lost: SheetExportError | null = null;
  if (remembered && !into && !pick) {
    try {
      return await saveIn(remembered, asked, language, onStage);
    } catch (e) {
      // Only a folder that is gone or no longer allowed is forgotten and asked for again. Anything
      // else (a full phone) is told, and the folder stays.
      if (!(e instanceof SheetExportError) || e.category !== 'write_failed') throw e;
      if (!isFolderLost(remembered, e.cause)) throw e;
      await saveExportFolder(null);
      lost = new SheetExportError('write_failed', e.cause, e.folder);
    }
  }

  let folder: Directory;
  try {
    folder = await withSystemScreen(() => Directory.pickDirectoryAsync(remembered ?? undefined));
  } catch (e) {
    if (isPickerCancel(e)) {
      // The save had started, so its sheet is up: it ends by saying what failed.
      if (lost) throw lost;
      return { status: 'canceled' };
    }
    reportExportFault('pick', e);
    throw new SheetExportError('write_failed', e);
  }
  return saveIn(folder.uri, asked, language, onStage);
}

/** Whether this build has the share sheet (a build from before it hides the button). */
export function canShare(): boolean {
  return requireOptionalNativeModule('ExpoSharing') !== null;
}

/** Removes the copies made for sharing. */
export function clearShareCopies(): void {
  try {
    const dir = new Directory(Paths.cache, SHARE_DIR);
    if (dir.exists) dir.delete();
  } catch {
    // The phone clears the cache by itself in time.
  }
}

/**
 * Opens the phone's share sheet (WhatsApp, Gmail, Drive) with a copy of the saved file. Closing
 * the share sheet is not an error.
 */
export async function shareNotebook(saved: SavedExport, dialogTitle: string): Promise<void> {
  clearShareCopies();
  const dir = new Directory(Paths.cache, SHARE_DIR);
  dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, saved.fileName);
  await file.write(saved.bytes);
  // Only once a build with the share sheet is known (canShare): loading it otherwise would throw.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Sharing = require('expo-sharing') as typeof import('expo-sharing');
  await withSystemScreen(() => Sharing.shareAsync(file.uri, { mimeType: XLSX_MIME, dialogTitle }));
}

/** Whether an app on the phone opens the saved file. */
export async function canOpenNotebook(saved: SavedExport): Promise<boolean> {
  try {
    return await new File(saved.uri).canPreview();
  } catch {
    return false;
  }
}

/** Opens the saved file in the app that opens Excel files (Sheets, Excel). */
export async function openNotebook(saved: SavedExport): Promise<void> {
  await new File(saved.uri).preview();
}
