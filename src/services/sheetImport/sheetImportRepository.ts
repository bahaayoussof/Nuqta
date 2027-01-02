import { randomUUID } from 'expo-crypto';

import type { ExistingPeople, ImportItem } from '@/features/sheetImport/plan';
import type { AppOccasion, OccasionWrites } from '@/features/sheetImport/occasions';
import type { PeopleDetails, PersonDetails } from '@/features/sheetImport/workbookTables';
import { parsePhone, toE164 } from '@/lib/phone';
import { foldLabel } from '@/lib/search';
import { LocalStoreError } from '@/services/db/db';
import { reportError } from '@/services/diagnostics/sentry';
import { PERSON_NOTES_MAX_LENGTH, PERSON_RELATIONSHIP_MAX_LENGTH } from '@/types/persons';
import { type Change, openLocalStore } from '@/services/db/localStore';

import { recordedKey } from './recordedKey';

/** A detail from the file, left out when it's longer than the app keeps (the form's own limit). */
const fit = (value: string | null | undefined, max: number): string | null =>
  value && value.length <= max ? value : null;

/**
 * A phone from the file in the one form the app stores, or none when it isn't a valid number. One
 * without its country's code came from an export on a phone set to that country: Egypt when it's
 * written just as the export writes an Egyptian number (the same digits can be a number in Korea
 * too), else this phone's country, else Egypt.
 */
const storedPhone = (value: string | null | undefined): string | null => {
  if (!value) return null;
  try {
    const egyptian = parsePhone(value, 'EG');
    if (egyptian?.isValid() && egyptian.formatNational() === value.trim()) return egyptian.number;
    return toE164(value) ?? toE164(value, 'EG');
  } catch {
    return null;
  }
};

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
 * and "احمد" are one person) and one transaction per item, with its own date and note, under the
 * occasion chosen for its row (`occasions`, Nuqta's own export), if any. People already in Nuqta are never changed: whether their names are made again or given
 * the transactions (`addTo`: the people who get them) was settled on the review screen.
 * A new person takes the relationship, phone and notes the file's People tab gives for that name
 * (`details`, Nuqta's own export). `alone`: that tab's people with no transactions in the file
 * and not in Nuqta yet (`peopleWithoutRows`), each made once with their details. Every item must
 * already be valid. The result counts new people only.
 */
export function planChanges(
  items: readonly ImportItem[],
  newId: () => string = randomUUID,
  addTo: ExistingPeople = new Map(),
  details: PeopleDetails = new Map(),
  alone: readonly PersonDetails[] = [],
  occasions?: OccasionWrites,
): { changes: Change[]; result: SheetImportResult } {
  const changes: Change[] = [];
  const newOccasions = new Map<string, string>();
  for (const { key, title, date, notes } of occasions?.create ?? []) {
    const id = newId();
    newOccasions.set(key, id);
    changes.push({
      entity: 'occasion',
      kind: 'create',
      id,
      values: { title: title.trim(), occasion_date: date, notes },
    });
  }
  const occasionId = (line: number): string | null => {
    const target = occasions?.byLine.get(line);
    if (!target) return null;
    return 'id' in target ? target.id : (newOccasions.get(target.key) ?? null);
  };
  const people = new Map<string, string>();
  let created = 0;
  const newPerson = (name: string, d: PersonDetails | undefined) => {
    const id = newId();
    created += 1;
    changes.push({
      entity: 'person',
      kind: 'create',
      id,
      values: {
        name,
        phone: storedPhone(d?.phone),
        relationship: fit(d?.relationship, PERSON_RELATIONSHIP_MAX_LENGTH),
        notes: fit(d?.notes, PERSON_NOTES_MAX_LENGTH),
      },
    });
    return id;
  };

  for (const item of items) {
    // The review only passes items with an amount; anything else stops the whole import here.
    const { amountMinor } = item;
    if (amountMinor === null) throw new SheetImportError('failed');
    const name = item.name.trim();
    const key = foldLabel(name);
    let personId = addTo.get(key) ?? people.get(key);
    if (!personId) {
      personId = newPerson(name, details.get(key));
      people.set(key, personId);
    }
    const note = item.note.trim();
    changes.push({
      entity: 'transaction',
      kind: 'create',
      id: newId(),
      values: {
        person_id: personId,
        occasion_id: occasionId(item.line),
        direction: item.direction,
        amount_minor: amountMinor,
        transaction_date: item.date,
        note: note === '' ? null : note,
      },
    });
  }

  for (const person of alone) {
    const key = foldLabel(person.name);
    if (key === '' || people.has(key) || addTo.has(key)) continue;
    people.set(key, newPerson(person.name.trim(), person));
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

/** The occasions already in Nuqta, for matching the file's. */
export async function listImportOccasions(): Promise<AppOccasion[]> {
  const rows = await (await openLocalStore()).listOccasionsWithSums();
  return rows.map((o) => ({
    id: o.id,
    title: String(o.title),
    date: typeof o.occasion_date === 'string' ? o.occasion_date : null,
    created_at: o.created_at,
    count: o.transaction_count,
    totalMinor: o.total_minor,
  }));
}

/** Saves the items in one transaction: all of them or, when any write fails, none. */
export async function importSheet(
  items: readonly ImportItem[],
  addTo?: ExistingPeople,
  details?: PeopleDetails,
  alone?: readonly PersonDetails[],
  occasions?: OccasionWrites,
): Promise<SheetImportResult> {
  const { changes, result } = planChanges(items, randomUUID, addTo, details, alone, occasions);
  try {
    await (await openLocalStore()).writeMany(changes);
  } catch (e) {
    const full = e instanceof LocalStoreError && e.category === 'storage_full';
    if (!full) reportError('sheet-import', e);
    throw new SheetImportError(full ? 'storage_full' : 'failed', e);
  }
  return result;
}
