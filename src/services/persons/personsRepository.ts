import type { Person, PersonInput } from '@/types/persons';

import { supabase } from '../auth/supabaseClient';

/**
 * The only module that talks to Supabase for persons (contracts/persons-service.md,
 * Constitution VIII). Ownership comes from RLS and the `user_id` column default — never from a
 * client-supplied id. There is deliberately no delete and no restore function (ADR-012, spec Q3).
 */

/** The closed error-category set of contracts/persons-service.md §Errors. */
export type PersonsErrorCategory = 'network' | 'not_found' | 'server_error';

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

/** Active persons of the signed-in user (archived ones are excluded, ADR-012). Unsorted. */
export async function listActivePersons(): Promise<Person[]> {
  const { data, error, status } = await supabase
    .from('persons')
    .select(PERSON_COLUMNS)
    .is('archived_at', null);
  if (error) {
    throw toRepositoryError({ error, status });
  }
  return (data as PersonRow[]).map(mapPersonRow);
}

/** Inserts a person owned by the caller (`user_id` is the column default `auth.uid()`). */
export async function createPerson(input: PersonInput): Promise<Person> {
  const { data, error, status } = await supabase
    .from('persons')
    .insert(toColumns(input))
    .select(PERSON_COLUMNS)
    .single();
  if (error) {
    throw toRepositoryError({ error, status });
  }
  return mapPersonRow(data as PersonRow);
}

/** One own person by id, active or archived (FR-021: records keep resolving their person). */
export async function getPerson(id: string): Promise<Person> {
  const { data, error, status } = await supabase
    .from('persons')
    .select(PERSON_COLUMNS)
    .eq('id', id)
    .single();
  if (error) {
    throw toRepositoryError({ error, status });
  }
  return mapPersonRow(data as PersonRow);
}

/** Edits an active own person. Archived, missing, or another user's row → `not_found`. */
export async function updatePerson(id: string, input: PersonInput): Promise<Person> {
  const { data, error, status } = await supabase
    .from('persons')
    .update(toColumns(input))
    .eq('id', id)
    .is('archived_at', null)
    .select(PERSON_COLUMNS)
    .single();
  if (error) {
    throw toRepositoryError({ error, status });
  }
  return mapPersonRow(data as PersonRow);
}

/**
 * One-way archive (ADR-012). Client time is fine: only null vs non-null matters (research R1).
 * Already archived, missing, or another user's row → `not_found`.
 */
export async function archivePerson(id: string): Promise<void> {
  const { data, error, status } = await supabase
    .from('persons')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id)
    .is('archived_at', null)
    .select('id');
  if (error) {
    throw toRepositoryError({ error, status });
  }
  if ((data as unknown[]).length === 0) {
    throw new PersonsRepositoryError('not_found');
  }
}
