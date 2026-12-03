import { randomUUID } from 'expo-crypto';

import {
  type AccountStore,
  requireCurrentStore,
  type SyncState,
} from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';
import type { Person, PersonInput } from '@/types/persons';

/**
 * Persons data access (contracts/persons-service.md, Constitution VIII). Since 004 every call reads
 * and writes the current account's local store (offline-first); the sync engine sends the queued
 * changes (`remote.ts` reuses `PERSON_COLUMNS` / `toRepositoryError`). Ownership on the server
 * still comes from RLS. There is deliberately no delete and no restore function (ADR-012, spec Q3).
 */

/** The closed error-category set of contracts/persons-service.md §Errors (+ 004 `storage_full`). */
export type PersonsErrorCategory = 'network' | 'not_found' | 'server_error' | 'storage_full';

export class PersonsRepositoryError extends Error {
  readonly category: PersonsErrorCategory;

  constructor(category: PersonsErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'PersonsRepositoryError';
    this.category = category;
  }
}

interface PostgrestFailure {
  error: { code?: string } | null;
  status: number;
}

/**
 * Classifies a failed PostgREST call. postgrest-js reports a request that never reached the
 * backend as `status: 0`; `PGRST116` is "0 rows" from `.single()` — the row is missing, archived,
 * or another user's (RLS hides it). Everything else, including a check-constraint or RLS
 * rejection, is `server_error`.
 */
export function toRepositoryError({ error, status }: PostgrestFailure): PersonsRepositoryError {
  if (status === 0) {
    return new PersonsRepositoryError('network', error);
  }
  if (error?.code === 'PGRST116') {
    return new PersonsRepositoryError('not_found', error);
  }
  return new PersonsRepositoryError('server_error', error);
}

export const PERSON_COLUMNS =
  'id, name, phone, relationship, notes, archived_at, created_at, updated_at';

export interface PersonRow {
  id: string;
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  sync_state?: SyncState;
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
    syncState: row.sync_state,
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
async function local<T>(fn: (store: AccountStore) => Promise<T>): Promise<T> {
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
async function activeRecord(store: AccountStore, id: string) {
  const rec = await store.get('person', id);
  if (!rec || rec.archived_at !== null) throw new PersonsRepositoryError('not_found');
  return rec;
}

/** Active persons of the current account (archived ones are excluded, ADR-012). Unsorted. */
export function listActivePersons(): Promise<Person[]> {
  return local(async (store) => (await store.list('person')).map(toPerson));
}

/** Creates a person locally with a client id (004: idempotent create on sync). */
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

/** One-way archive (ADR-012). Already archived or missing → `not_found`. */
export function archivePerson(id: string): Promise<void> {
  return local(async (store) => {
    await activeRecord(store, id);
    await store.writeChange('person', 'archive', id, {});
  });
}
