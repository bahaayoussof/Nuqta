// Server side of sync (004): one PostgREST request per outbox op plus reconciliation reads, and
// the full pull. Contract: specs/004-offline-first/contracts/sync-protocol.md §Operation →
// request → outcome and §Error classification. Every send is idempotent: client id on create,
// `last_op_id` + `version` guard on update/archive.
import { supabase } from '@/services/auth/supabaseClient';
import type { Entity, OutboxOp, ServerRow, SyncErrorCategory } from '@/services/local/accountStore';
import { OCCASION_COLUMNS } from '@/services/occasions/occasionsRepository';
import { PERSON_COLUMNS } from '@/services/persons/personsRepository';

import { takeRetryAfterMs } from './retryAfter';

export type RetryCategory = Extract<
  SyncErrorCategory,
  'network' | 'timeout' | 'server_error' | 'rate_limited' | 'unknown_error'
>;

export type Failure =
  | { outcome: 'retry'; category: RetryCategory; retryAfterMs?: number }
  | { outcome: 'blocked'; category: SyncErrorCategory }
  | { outcome: 'auth_required' };

export type SendOutcome = { outcome: 'confirmed'; row: ServerRow } | Failure;

type Response = {
  data: unknown;
  error: { code?: string; message: string } | null;
  status: number;
};

/** 006: columns of `public.transactions` the client reads (0010). */
export const TRANSACTION_COLUMNS =
  'id, person_id, occasion_id, direction, amount_minor, transaction_date, note, archived_at, created_at, updated_at';

const TABLES: Record<Entity, { table: 'persons' | 'occasions' | 'transactions'; columns: string }> = {
  person: { table: 'persons', columns: `${PERSON_COLUMNS}, version, last_op_id` },
  occasion: { table: 'occasions', columns: `${OCCASION_COLUMNS}, version, last_op_id` },
  transaction: { table: 'transactions', columns: `${TRANSACTION_COLUMNS}, version, last_op_id` },
};

/** Rows requested per pull page; the server may return fewer (PostgREST `max_rows`). */
export const PULL_PAGE = 1000;

const AUTH_REQUIRED = { outcome: 'auth_required' } as const;
const blocked = (category: SyncErrorCategory): Failure => ({ outcome: 'blocked', category });
const NO_ROWS = 'PGRST116';

/** §Error classification; 401 is handled by `withAuthRetry` before this runs. */
function classify({ error, status }: Response): Failure {
  if (status === 0) {
    const category = /abort/i.test(error?.message ?? '') ? 'timeout' : 'network';
    return { outcome: 'retry', category };
  }
  if (status === 401) return AUTH_REQUIRED;
  if (status === 429) {
    const retryAfterMs = takeRetryAfterMs();
    return { outcome: 'retry', category: 'rate_limited', ...(retryAfterMs && { retryAfterMs }) };
  }
  const code = error?.code ?? '';
  if (status >= 500 || /^PGRST00[0-3]$/.test(code)) {
    return { outcome: 'retry', category: 'server_error' };
  }
  if (code === '23503') return blocked('dependency_missing'); // 006: referenced row not found
  if (code === '23514' || code.startsWith('22')) return blocked('validation');
  if (code === '42501') return blocked('forbidden');
  return { outcome: 'retry', category: 'unknown_error' };
}

let refreshing: Promise<boolean> | null = null;

/**
 * One token refresh at a time. Requests that run together (the three tables of a pull) can all
 * get a 401 for the same expired token; they share one `refreshSession()` instead of each spending
 * the same refresh token, which the server may treat as reuse and end the session.
 */
function refreshOnce(): Promise<boolean> {
  refreshing ??= supabase.auth
    .refreshSession()
    .then(
      ({ error }) => !error,
      () => false,
    )
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** 401 → one shared token refresh, then the request once more; still rejected → auth_required. */
async function withAuthRetry(request: () => PromiseLike<Response>): Promise<Response | null> {
  const first = await request();
  if (first.status !== 401) return first;
  if (!(await refreshOnce())) return null;
  const second = await request();
  return second.status === 401 ? null : second;
}

/** The own server row (`null` = none visible), or why it could not be read. */
export async function readById(entity: Entity, id: string): Promise<ServerRow | null | Failure> {
  const { table, columns } = TABLES[entity];
  const res = await withAuthRetry(() => supabase.from(table).select(columns).eq('id', id).single());
  if (!res) return AUTH_REQUIRED;
  if (!res.error) return res.data as ServerRow;
  return res.error.code === NO_ROWS ? null : classify(res);
}

export const isFailure = (v: unknown): v is Failure =>
  typeof v === 'object' && v !== null && 'outcome' in v;

/**
 * `ownerId` = the store's account. A create names it as `user_id`, so RLS `with check` rejects the
 * insert if the session changed to another account after the gate check (never lands in another
 * account); updates/archives under another identity match no row (RLS `using`).
 */
export async function sendOp(
  op: OutboxOp,
  baseVersion: number | null,
  ownerId: string,
): Promise<SendOutcome> {
  const { table, columns } = TABLES[op.entity];
  const payload = JSON.parse(op.payload) as Record<string, unknown>;

  if (op.kind === 'create') {
    const res = await withAuthRetry(() =>
      supabase
        .from(table)
        .insert({ ...payload, id: op.entity_id, user_id: ownerId, last_op_id: op.op_id })
        .select(columns)
        .single(),
    );
    if (!res) return AUTH_REQUIRED;
    if (!res.error) return { outcome: 'confirmed', row: res.data as ServerRow };
    if (res.error.code !== '23505') return classify(res);
    // Same id already exists: our earlier send landed (visible), or the id is not ours.
    const row = await readById(op.entity, op.entity_id);
    if (isFailure(row)) return row;
    if (row) return { outcome: 'confirmed', row };
    // U9: a transaction id taken by another account can never succeed → its own reason.
    return blocked(op.entity === 'transaction' ? 'id_collision' : 'server_error');
  }

  if (baseVersion === null) return blocked('not_found'); // never created on the server
  const changes =
    op.kind === 'archive'
      ? { archived_at: new Date().toISOString(), last_op_id: op.op_id }
      : { ...payload, last_op_id: op.op_id };
  const res = await withAuthRetry(() =>
    supabase
      .from(table)
      .update(changes)
      .eq('id', op.entity_id)
      .eq('version', baseVersion)
      .is('archived_at', null)
      .select(columns)
      .single(),
  );
  if (!res) return AUTH_REQUIRED;
  if (!res.error) return { outcome: 'confirmed', row: res.data as ServerRow };
  if (res.error.code !== NO_ROWS) return classify(res);

  // 0 rows: find out why (reconciliation read).
  const row = await readById(op.entity, op.entity_id);
  if (isFailure(row)) return row;
  if (!row) return blocked('not_found');
  if (row.last_op_id === op.op_id) return { outcome: 'confirmed', row };
  if (row.archived_at !== null) {
    return op.kind === 'archive' ? { outcome: 'confirmed', row } : blocked('archived_remotely');
  }
  if (row.version !== baseVersion) return blocked('conflict');
  return { outcome: 'retry', category: 'unknown_error' };
}

export type PullResult = { outcome: 'ok'; rows: Record<Entity, ServerRow[]> } | Failure;

/**
 * Every own row of one table, archived included, in keyset pages; or why it could not be read.
 * With `since`, only rows changed at or after it (`updated_at`, set by the server on every write).
 */
async function pullTable(entity: Entity, since: string | null): Promise<ServerRow[] | Failure> {
  const { table, columns } = TABLES[entity];
  const all: ServerRow[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  for (;;) {
    const after = cursor;
    const res = await withAuthRetry(() => {
      const select = supabase.from(table).select(columns);
      const changed = since === null ? select : select.gte('updated_at', since);
      return (after === null ? changed : changed.gt('id', after)).order('id').limit(PULL_PAGE);
    });
    if (!res) return AUTH_REQUIRED;
    if (res.error) return classify(res);
    const page = res.data as ServerRow[];
    if (page.length === 0) return all;
    for (const row of page) {
      if (seen.has(row.id)) return { outcome: 'retry', category: 'server_error' };
      seen.add(row.id);
    }
    all.push(...page);
    cursor = page[page.length - 1].id;
  }
}

/**
 * Every own row of the three tables, archived included (RLS scopes to the caller); 006 research
 * R8: keyset pages per table (`order('id')`, `gt` last id). A table ends only on an empty page —
 * a short page may just be the server's `max_rows` cap. Any failure, or a repeated id (the server
 * ignored the cursor), fails the whole pull; nothing is returned for a partial read.
 *
 * The tables are read at the same time (each keeps its own cursor), so a pull waits for the
 * slowest table instead of the sum of all three. With several failures, the first table's in
 * entity order is reported, as when they were read one after another.
 *
 * `since` (an ISO time) makes it an incremental pull: only rows the server changed at or after it.
 * Rows are never physically deleted (archive is an update), so a changed row is never missed by
 * leaving it out; the caller picks `since` with a margin for writes that commit late.
 */
export async function pullAll(since: string | null = null): Promise<PullResult> {
  const entities = Object.keys(TABLES) as Entity[];
  const results = await Promise.all(entities.map((entity) => pullTable(entity, since)));
  const rows = {} as Record<Entity, ServerRow[]>;
  for (const [i, entity] of entities.entries()) {
    const result = results[i];
    if (isFailure(result)) return result;
    rows[entity] = result;
  }
  return { outcome: 'ok', rows };
}

/** Newest server `updated_at` among pulled rows, in ms; null when there are none. */
export function newestUpdate(rows: Record<Entity, ServerRow[]>): number | null {
  let newest: number | null = null;
  for (const row of Object.values(rows).flat()) {
    const value = row.updated_at;
    if (typeof value !== 'string') continue;
    // Postgres sends microseconds; keep milliseconds so every engine parses it.
    const at = Date.parse(value.replace(/(\.\d{3})\d+/, '$1'));
    if (!Number.isNaN(at) && (newest === null || at > newest)) newest = at;
  }
  return newest;
}
