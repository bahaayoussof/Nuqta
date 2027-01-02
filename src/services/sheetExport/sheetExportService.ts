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

/**
 * Settings → Your notebook as a sheet → Export (owner, Dec 25, version 2 of export-flow.png): no
 * screen of its own. The first export asks for a folder (Android's own picker, so no storage
 * permission) and remembers it; later ones save there straight away. A folder that's gone or no
 * longer allowed opens the picker again. The file can then be opened, or shared from a copy in the
 * app's cache (the share sheet takes only the app's own files).
 */

export type SheetExportErrorCategory = 'read_failed' | 'write_failed';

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
    throw new SheetExportError('read_failed', e);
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

async function writeInto(folderUri: string, name: string, bytes: Uint8Array) {
  // A new file every time: the phone adds " (1)" to a taken name, so an earlier export stays.
  const file = new Directory(folderUri).createFile(name, XLSX_MIME);
  await file.write(bytes);
  return file.uri;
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

  if (into && !pick && folderStillThere(into)) {
    const data = await notebookBytes(language, onStage);
    try {
      onStage('write', folderName(into));
      const uri = await writeInto(into, asked, data.bytes);
      await saveExportFolder(into);
      return {
        status: 'saved',
        fileName: savedFileName(uri, asked),
        folder: folderName(into),
        uri,
        ...data,
      };
    } catch (e) {
      throw new SheetExportError('write_failed', e, folderName(into), into);
    }
  }

  if (remembered && !pick) {
    const data = await notebookBytes(language, onStage);
    try {
      onStage('write', folderName(remembered));
      const uri = await writeInto(remembered, asked, data.bytes);
      return {
        status: 'saved',
        fileName: savedFileName(uri, asked),
        folder: folderName(remembered),
        uri,
        ...data,
      };
    } catch {
      // Gone, or no longer allowed: forget it and ask for a folder.
      await saveExportFolder(null);
    }
  }

  let folder: Directory;
  try {
    folder = await withSystemScreen(() => Directory.pickDirectoryAsync(remembered ?? undefined));
  } catch (e) {
    if (isPickerCancel(e)) return { status: 'canceled' };
    throw new SheetExportError('write_failed', e);
  }
  const data = await notebookBytes(language, onStage);
  try {
    onStage('write', folderName(folder.uri));
    const uri = await writeInto(folder.uri, asked, data.bytes);
    await saveExportFolder(folder.uri);
    return {
      status: 'saved',
      fileName: savedFileName(uri, asked),
      folder: folderName(folder.uri),
      uri,
      ...data,
    };
  } catch (e) {
    throw new SheetExportError('write_failed', e, folderName(folder.uri), folder.uri);
  }
}

/** Whether this build has the share sheet (a build from before it hides the button). */
export function canShare(): boolean {
  return requireOptionalNativeModule('ExpoSharing') !== null;
}

const SHARE_DIR = 'notebook-share';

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
