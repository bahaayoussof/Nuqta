import { randomUUID } from 'expo-crypto';

import { deriveBalanceFromTotals, type BalanceStatus } from '@/lib/balance';
import { type LocalStore, requireCurrentStore } from '@/services/local/localStore';
import { LocalStoreError } from '@/services/local/db';
import type { Person, PersonInput } from '@/types/persons';

/**
 * Persons data access (contracts/persons-service.md, Constitution VIII). Every call reads and writes
 * the device's local store. Delete is for good and has no restore (`archivePerson`).
 */

/** The closed error-category set of contracts/persons-service.md §Errors (+ 004 `storage_full`). */
export type PersonsErrorCategory = 'not_found' | 'server_error' | 'storage_full';

export class PersonsRepositoryError extends Error {
  readonly category: PersonsErrorCategory;

  constructor(category: PersonsErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'PersonsRepositoryError';
    this.category = category;
  }
}

export interface PersonRow {
  id: string;
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export function mapPersonRow(row: PersonRow): Person {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    relationship: row.relationship,
    notes: row.notes,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** The editable columns of a create/update — never `user_id` or `archived_at`. */
const toColumns = ({ name, phone, relationship, notes }: PersonInput) => ({
  name,
  phone,
  relationship,
  notes,
});

/** Runs `fn` on the current store; local failures map to this repository's categories. */
async function local<T>(fn: (store: LocalStore) => Promise<T>): Promise<T> {
  try {
    return await fn(requireCurrentStore());
  } catch (e) {
    if (e instanceof PersonsRepositoryError) throw e;
    const full = e instanceof LocalStoreError && e.category === 'storage_full';
    throw new PersonsRepositoryError(full ? 'storage_full' : 'server_error', e);
  }
}

const toPerson = (row: unknown) => mapPersonRow(row as PersonRow);

/** An active person of this account, else `not_found` (archived, missing). */
async function activeRecord(store: LocalStore, id: string) {
  const rec = await store.get('person', id);
  if (!rec || rec.archived_at !== null) throw new PersonsRepositoryError('not_found');
  return rec;
}

/** Active persons of the current account (archived ones are excluded, ADR-012). Unsorted. */
export function listActivePersons(): Promise<Person[]> {
  return local(async (store) => (await store.list('person')).map(toPerson));
}

/** A Persons tab page row: the person with its derived balance (from the SQL totals). */
export interface PersonPageItem extends Person {
  balanceMinor: bigint;
  status: BalanceStatus;
}

/**
 * One page of the Persons tab: active persons with derived balances, in normalized-name order
 * (the SQL order — alphabetical by the folded name, not the collator order of the full-list
 * hook). The total counts every match, not just this page.
 */
export function listPersonsPage(params: {
  query?: string;
  status?: 'all' | BalanceStatus;
  /** Left out for everyone, `null` for no relationship, else one relationship group. */
  relationship?: string | null;
  limit?: number;
  offset?: number;
}): Promise<{ items: PersonPageItem[]; total: number }> {
  return local(async (store) => {
    const { items, total } = await store.listPersonsPage(params);
    return {
      items: items.map((row) => ({
        ...toPerson(row),
        ...deriveBalanceFromTotals(BigInt(row.received), BigInt(row.paid)),
      })),
      total,
    };
  });
}

/** A Persons tab relationship group: its folded key, its most used spelling, its person count. */
export interface RelationshipGroup {
  key: string;
  label: string;
  count: number;
}

/** Relationship groups of active persons, most people first, and how many have none. */
export function listPersonRelationships(): Promise<{ groups: RelationshipGroup[]; none: number }> {
  return local((store) => store.listPersonRelationships());
}

/** Persons chip counts over every active person (not narrowed by search). */
export function countPersonsByStatus(): Promise<{
  all: number;
  positive: number;
  negative: number;
  settled: number;
}> {
  return local((store) => store.countPersonsByStatus());
}

/** Creates a person locally with a client id. */
export function createPerson(input: PersonInput): Promise<Person> {
  return local(async (store) =>
    toPerson(await store.writeChange('person', 'create', randomUUID(), toColumns(input))),
  );
}

/** One own person by id, active or archived (FR-021: records keep resolving their person). */
export function getPerson(id: string): Promise<Person> {
  return local(async (store) => {
    const rec = await store.get('person', id);
    if (!rec) throw new PersonsRepositoryError('not_found');
    return toPerson(rec);
  });
}

/** Edits an active own person. Archived or missing → `not_found`. */
export function updatePerson(id: string, input: PersonInput): Promise<Person> {
  return local(async (store) => {
    await activeRecord(store, id);
    return toPerson(await store.writeChange('person', 'update', id, toColumns(input)));
  });
}

/**
 * Deletes a person for good, and their transactions with them (each one is marked deleted, so a
 * backup merge can't bring it back). Already deleted or missing → `not_found`.
 */
export function archivePerson(id: string): Promise<void> {
  return local(async (store) => {
    await activeRecord(store, id);
    if (!(await store.remove('person', id))) {
      throw new PersonsRepositoryError('not_found');
    }
  });
}
