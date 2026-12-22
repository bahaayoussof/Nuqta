import { Directory } from 'expo-file-system';

import {
  buildExportCsv,
  type ExportLanguage,
  type ExportPerson,
  type ExportResult,
  type ExportTransaction,
  exportFileName,
} from '@/features/sheetExport/csvExport';
import { requireCurrentStore } from '@/services/local/localStore';

export type SheetExportErrorCategory = 'read_failed' | 'write_failed';

export class SheetExportError extends Error {
  readonly category: SheetExportErrorCategory;

  constructor(category: SheetExportErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'SheetExportError';
    this.category = category;
  }
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** What the export holds, read from the local store (active records only). */
export async function readExportData(): Promise<{
  persons: ExportPerson[];
  transactions: ExportTransaction[];
}> {
  const store = requireCurrentStore();
  const [persons, transactions] = await Promise.all([
    store.list('person'),
    store.listTransactionsWithNames(),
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
      occasion_title: t.occasion_title,
      direction: t.direction === 'PAID' ? 'PAID' : 'RECEIVED',
      amount_minor: Number(t.amount_minor),
      transaction_date: str(t.transaction_date) ?? '',
      note: str(t.note),
      created_at: t.created_at,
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

export type SheetExportOutcome =
  { status: 'saved'; fileName: string; result: ExportResult } | { status: 'canceled' };

/**
 * Asks for a folder (Android's own folder picker, so no storage permission), then writes the CSV
 * there. The phone names the file `nuqta-YYYY-MM-DD.csv`, or adds " (1)" when that name is taken.
 * Nothing is read until a folder is picked, so the file holds what's in Nuqta at that moment.
 */
export async function exportSheet(
  language: ExportLanguage,
  today: string,
): Promise<SheetExportOutcome> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (isPickerCancel(e)) return { status: 'canceled' };
    throw new SheetExportError('write_failed', e);
  }

  let result: ExportResult;
  try {
    const { persons, transactions } = await readExportData();
    result = buildExportCsv(persons, transactions, language);
  } catch (e) {
    throw new SheetExportError('read_failed', e);
  }

  try {
    const fileName = exportFileName(today);
    const file = folder.createFile(fileName, 'text/csv');
    await file.write(result.text);
    // The asked-for name: a folder picked this way gives the file a content URI, not a path.
    return { status: 'saved', fileName, result };
  } catch (e) {
    throw new SheetExportError('write_failed', e);
  }
}
