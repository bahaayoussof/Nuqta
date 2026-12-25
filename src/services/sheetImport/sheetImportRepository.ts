import { randomUUID } from 'expo-crypto';

import {
  type ExistingPeople,
  foldLabel,
  type ImportItem,
  recordedKey,
} from '@/features/sheetImport/plan';
import { LocalStoreError } from '@/services/db/db';
import { type Change, openLocalStore } from '@/services/db/localStore';

export type SheetImportErrorCategory = 'storage_full' | 'failed';

export class SheetImportError extends Error {
  readonly category: SheetImportErrorCategory;

  constructor(category: SheetImportErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'SheetImportError';
    this.category = category;
  }
}

export interface SheetImportResult {
  persons: number;
  transactions: number;
}

/**
 * The writes for the items the user chose: one new person per distinct name (folded, so "أحمد"
 * and "احمد" are one person) and one transaction per item, with its own date and note and no
 * occasion. People already in Nuqta are never changed: whether their names are made again or given
 * the transactions (`addTo`: the people who get them) was settled on the review screen.
 * Every item must already be valid. The result counts new people only.
 */
export function planChanges(
  items: readonly ImportItem[],
  newId: () => string = randomUUID,
  addTo: ExistingPeople = new Map(),
): { changes: Change[]; result: SheetImportResult } {
  const changes: Change[] = [];
  const people = new Map<string, string>();
  let created = 0;

  for (const item of items) {
    const name = item.name.trim();
    const key = foldLabel(name);
    let personId = addTo.get(key) ?? people.get(key);
    if (!personId) {
      personId = newId();
      people.set(key, personId);
      created += 1;
      changes.push({
        entity: 'person',
        kind: 'create',
        id: personId,
        values: { name, phone: null, relationship: null, notes: null },
      });
    }
    const note = item.note.trim();
    changes.push({
      entity: 'transaction',
      kind: 'create',
      id: newId(),
      values: {
        person_id: personId,
        occasion_id: null,
        direction: item.direction,
        amount_minor: item.amountMinor!,
        transaction_date: item.date,
        note: note === '' ? null : note,
      },
    });
  }

  return { changes, result: { persons: created, transactions: items.length } };
}

/** The transactions already in Nuqta, by `recordedKey`, with and without the date; no deleted ones. */
export async function listRecorded(): Promise<ReadonlySet<string>> {
  const rows = await (await openLocalStore()).recordedTransactions();
  return new Set(
    rows.flatMap((r) =>
      [r.transaction_date, null].map((date) =>
        recordedKey(r.person_id, r.direction, r.amount_minor, date),
      ),
    ),
  );
}

/** Saves the items in one transaction: all of them or, when any write fails, none. */
export async function importSheet(
  items: readonly ImportItem[],
  addTo?: ExistingPeople,
): Promise<SheetImportResult> {
  const { changes, result } = planChanges(items, randomUUID, addTo);
  try {
    await (await openLocalStore()).writeMany(changes);
  } catch (e) {
    const full = e instanceof LocalStoreError && e.category === 'storage_full';
    throw new SheetImportError(full ? 'storage_full' : 'failed', e);
  }
  return result;
}
