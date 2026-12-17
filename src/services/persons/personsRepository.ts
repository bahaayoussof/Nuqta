import { randomUUID } from 'expo-crypto';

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
 * Deletes a person for good. Their transactions go with them, unless `keepTransactions`: then the
 * person stays hidden with the name only, so those transactions keep showing who they were with.
 * Already deleted or missing → `not_found`.
 */
export function archivePerson(
  id: string,
  { keepTransactions = false }: { keepTransactions?: boolean } = {},
): Promise<void> {
  return local(async (store) => {
    await activeRecord(store, id);
    if (!(await store.remove('person', id, { keepTransactions }))) {
      throw new PersonsRepositoryError('not_found');
    }
  });
}
