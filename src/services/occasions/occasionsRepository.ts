import type { Occasion, OccasionInput, OccasionType } from '@/types/occasions';

import { supabase } from '../auth/supabaseClient';

/**
 * The only module that talks to Supabase for occasions (contracts/occasions-service.md,
 * Constitution VIII). Ownership comes from RLS and the `user_id` column default — never from a
 * client-supplied id. There is deliberately no delete and no restore function (spec Q1).
 */

/** The closed error-category set of contracts/occasions-service.md §Errors. */
export type OccasionsErrorCategory = 'network' | 'not_found' | 'server_error';

export class OccasionsRepositoryError extends Error {
  readonly category: OccasionsErrorCategory;

  constructor(category: OccasionsErrorCategory, cause?: unknown) {
    super(category, { cause });
    this.name = 'OccasionsRepositoryError';
    this.category = category;
  }
}

interface PostgrestFailure {
  error: { code?: string } | null;
  status: number;
}

/**
 * Same classification as the persons repository: `status: 0` = never reached the backend;
 * `PGRST116` = 0 rows from `.single()` (missing, archived, or another user's); anything else,
 * including a check-constraint or RLS rejection, is `server_error`.
 */
// ponytail: second copy of the persons mapper; extract a shared helper when Transactions adds a third
export function toRepositoryError({ error, status }: PostgrestFailure): OccasionsRepositoryError {
  if (status === 0) {
    return new OccasionsRepositoryError('network', error);
  }
  if (error?.code === 'PGRST116') {
    return new OccasionsRepositoryError('not_found', error);
  }
  return new OccasionsRepositoryError('server_error', error);
}

export const OCCASION_COLUMNS =
  'id, title, type, occasion_date, notes, archived_at, created_at, updated_at';

export interface OccasionRow {
  id: string;
  title: string;
  type: OccasionType;
  occasion_date: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export function mapOccasionRow(row: OccasionRow): Occasion {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    date: row.occasion_date,
    notes: row.notes,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** The editable columns of a create/update — never `user_id` or `archived_at`. */
const toColumns = ({ title, type, date, notes }: OccasionInput) => ({
  title,
  type,
  occasion_date: date,
  notes,
});

/** Active occasions of the signed-in user, newest date first, undated last (FR-010). */
export async function listActiveOccasions(): Promise<Occasion[]> {
  const { data, error, status } = await supabase
    .from('occasions')
    .select(OCCASION_COLUMNS)
    .is('archived_at', null)
    .order('occasion_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) {
    throw toRepositoryError({ error, status });
  }
  return (data as OccasionRow[]).map(mapOccasionRow);
}

/** One own occasion by id, active or archived (FR-022: records keep resolving their occasion). */
export async function getOccasion(id: string): Promise<Occasion> {
  const { data, error, status } = await supabase
    .from('occasions')
    .select(OCCASION_COLUMNS)
    .eq('id', id)
    .single();
  if (error) {
    throw toRepositoryError({ error, status });
  }
  return mapOccasionRow(data as OccasionRow);
}

/** Inserts an occasion owned by the caller (`user_id` is the column default `auth.uid()`). */
export async function createOccasion(input: OccasionInput): Promise<Occasion> {
  const { data, error, status } = await supabase
    .from('occasions')
    .insert(toColumns(input))
    .select(OCCASION_COLUMNS)
    .single();
  if (error) {
    throw toRepositoryError({ error, status });
  }
  return mapOccasionRow(data as OccasionRow);
}

/** Edits an active own occasion. Archived, missing, or another user's row → `not_found`. */
export async function updateOccasion(id: string, input: OccasionInput): Promise<Occasion> {
  const { data, error, status } = await supabase
    .from('occasions')
    .update(toColumns(input))
    .eq('id', id)
    .is('archived_at', null)
    .select(OCCASION_COLUMNS)
    .single();
  if (error) {
    throw toRepositoryError({ error, status });
  }
  return mapOccasionRow(data as OccasionRow);
}

/**
 * One-way archive (spec Q1). Client time is fine: only null vs non-null matters.
 * Already archived, missing, or another user's row → `not_found`.
 */
export async function archiveOccasion(id: string): Promise<void> {
  const { data, error, status } = await supabase
    .from('occasions')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id)
    .is('archived_at', null)
    .select('id');
  if (error) {
    throw toRepositoryError({ error, status });
  }
  if ((data as unknown[]).length === 0) {
    throw new OccasionsRepositoryError('not_found');
  }
}
