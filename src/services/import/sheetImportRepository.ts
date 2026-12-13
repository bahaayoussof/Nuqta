import { randomUUID } from 'expo-crypto';

import type { ImportPlan } from '@/features/sheetImport/plan';
import { LocalStoreError } from '@/services/local/db';
import { type Change, requireCurrentStore } from '@/services/local/localStore';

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
 * Saves an import plan in one transaction: new people, the notes it adds to existing people, and
 * one transaction per amount, all dated `date` (`YYYY-MM-DD`) and with no occasion. Rows with an
 * issue are left out. Nothing is saved when any write fails.
 */
export function planChanges(
  plan: ImportPlan,
  date: string,
  newId: () => string = randomUUID,
): { changes: Change[]; result: SheetImportResult } {
  const changes: Change[] = [];
  const newIds = new Map<string, string>();
  let transactions = 0;

  for (const row of plan.rows) {
    if (row.issue) continue;
    let personId: string;
    if (row.target.kind === 'existing') {
      personId = row.target.id;
    } else {
      const known = newIds.get(row.target.key);
      if (known) {
        personId = known;
      } else {
        personId = newId();
        newIds.set(row.target.key, personId);
        changes.push({
          entity: 'person',
          kind: 'create',
          id: personId,
          values: {
            name: row.name,
            phone: null,
            relationship: null,
            notes: plan.notes.get(`new:${row.target.key}`) ?? null,
          },
        });
      }
    }
    for (const [direction, amount] of [
      ['RECEIVED', row.receivedMinor],
      ['PAID', row.paidMinor],
    ] as const) {
      if (amount <= 0) continue;
      transactions++;
      changes.push({
        entity: 'transaction',
        kind: 'create',
        id: newId(),
        values: {
          person_id: personId,
          occasion_id: null,
          direction,
          amount_minor: amount,
          transaction_date: date,
          note: null,
        },
      });
    }
  }

  for (const [key, notes] of plan.notes) {
    if (key.startsWith('new:')) continue;
    changes.push({ entity: 'person', kind: 'update', id: key, values: { notes } });
  }

  return { changes, result: { persons: newIds.size, transactions } };
}

export async function importSheet(plan: ImportPlan, date: string): Promise<SheetImportResult> {
  const { changes, result } = planChanges(plan, date);
  try {
    await requireCurrentStore().writeMany(changes);
  } catch (e) {
    const full = e instanceof LocalStoreError && e.category === 'storage_full';
    throw new SheetImportError(full ? 'storage_full' : 'failed', e);
  }
  return result;
}
