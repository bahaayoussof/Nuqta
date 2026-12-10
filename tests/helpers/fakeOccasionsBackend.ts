/**
 * In-memory stand-in for `supabase.from('occasions')` (ADR-020: Jest mocks, no real project),
 * modeled on `fakePersonsBackend.ts`. Rows are scoped like the real RLS policies
 * (contracts/rls-policies.md): another user's rows are invisible, archived rows are not updatable,
 * and `user_id` comes from the signed-in user (a payload naming another owner is rejected like
 * `with check`). Results use postgrest-js shapes:
 * `{ data, error, status }`, `status: 0` when the request never reached the backend, `PGRST116`
 * when `.single()` finds no row. `.order()` supports `ascending` and `nullsFirst` like PostgREST.
 */

import type { OccasionRow } from '@/services/occasions/occasionsRepository';
import { OCCASION_TYPES } from '@/types/occasions';

import { duplicateKey, type Failure, failureResult, type Result, rlsViolation } from './fakeFailures';
import { fakeTransactions } from './fakeTransactionsBackend';

/** `version` / `last_op_id`: migration 0008 (004) — the server bumps `version` on every update. */
type StoredRow = OccasionRow & { user_id: string; version: number; last_op_id: string | null };
type Payload = Partial<StoredRow>;
type Order = { column: keyof OccasionRow; ascending: boolean; nullsFirst: boolean };

const rows = new Map<string, StoredRow>();
let currentUser = 'user-a';
let nextFailure: Failure | null = null;
let dropNext = false;
let maxRows = Infinity;
let idCounter = 0;
/** Column set of each update request, in order (004: updates send only changed fields). */
const updates: { id?: string; columns: string[] }[] = [];

const strip = ({ user_id: _owner, ...row }: StoredRow): OccasionRow => row;

/** Each insert gets a later `created_at`, so "newest created first" is observable. */
const createdAt = (counter: number) => new Date(Date.UTC(2026, 9, 22, 0, 0, counter)).toISOString();

/** The 0006 check constraints: trimmed title 1–100, one of the six types, notes null or trimmed 1–500. */
const violatesChecks = (payload: Payload, isInsert: boolean) => {
  const { title, type, notes } = payload;
  if (isInsert || title !== undefined) {
    if (!title || title !== title.trim() || title.length > 100) return true;
  }
  if (isInsert || type !== undefined) {
    if (!type || !(OCCASION_TYPES as readonly string[]).includes(type)) return true;
  }
  return notes != null && (notes === '' || notes !== notes.trim() || notes.length > 500);
};

const checkViolation: Result = {
  data: null,
  error: { code: '23514', message: 'check violation' },
  status: 400,
};

function compare(a: StoredRow, b: StoredRow, { column, ascending, nullsFirst }: Order) {
  const [x, y] = [a[column], b[column]];
  if (x === y) return 0;
  if (x === null) return nullsFirst ? -1 : 1;
  if (y === null) return nullsFirst ? 1 : -1;
  return (x < y ? -1 : 1) * (ascending ? 1 : -1);
}

class Query implements PromiseLike<Result> {
  private filters: ((row: StoredRow) => boolean)[] = [(row) => row.user_id === currentUser];
  private orders: Order[] = [];
  private max = Infinity;
  private expectOne = false;

  constructor(
    private readonly op: 'select' | 'insert' | 'update',
    private readonly payload?: Payload,
  ) {}

  select(_columns?: string) {
    return this;
  }

  eq(column: keyof StoredRow, value: unknown) {
    this.filters.push((row) => row[column] === value);
    if (this.op === 'update' && column === 'id') updates.at(-1)!.id = value as string;
    return this;
  }

  is(column: keyof StoredRow, value: null) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  // PostgREST default: nulls last when ascending, first when descending.
  order(column: keyof OccasionRow, options: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    const ascending = options.ascending ?? true;
    this.orders.push({ column, ascending, nullsFirst: options.nullsFirst ?? !ascending });
    return this;
  }

  /** 006 T006: keyset paging (`gt('id', x)`, `limit(n)`; `order('id')` above). */
  gt(column: keyof StoredRow, value: string) {
    this.filters.push((row) => String(row[column]) > value);
    return this;
  }

  /** Incremental pull: rows whose timestamp is at or after `value` (compared as times). */
  gte(column: keyof StoredRow, value: string) {
    this.filters.push((row) => Date.parse(String(row[column])) >= Date.parse(value));
    return this;
  }

  limit(n: number) {
    this.max = n;
    return this;
  }

  single() {
    this.expectOne = true;
    return this;
  }

  private run(): Result {
    if (nextFailure) {
      const failure = nextFailure;
      nextFailure = null;
      return failureResult(failure);
    }
    const result = this.apply();
    if (dropNext && this.op !== 'select') {
      dropNext = false;
      return failureResult('network'); // applied, response lost
    }
    return result;
  }

  private apply(): Result {
    let affected: StoredRow[];
    if (this.op === 'insert') {
      const payload = this.payload ?? {};
      if (payload.user_id !== undefined && payload.user_id !== currentUser) return rlsViolation;
      // Same checks as the table's constraints; RLS rejects a pre-archived insert.
      if (violatesChecks(payload, true) || payload.archived_at != null) {
        return checkViolation;
      }
      idCounter += 1;
      const id = payload.id ?? `occasion-${idCounter}`;
      if (rows.has(id)) return duplicateKey; // primary key spans all owners
      const row: StoredRow = {
        id,
        title: payload.title!,
        type: payload.type!,
        occasion_date: payload.occasion_date ?? null,
        notes: payload.notes ?? null,
        archived_at: null,
        created_at: createdAt(idCounter),
        updated_at: createdAt(idCounter),
        user_id: currentUser,
        version: 1,
        last_op_id: payload.last_op_id ?? null,
      };
      rows.set(row.id, row);
      affected = [row];
    } else {
      const matching = [...rows.values()].filter((row) => this.filters.every((keep) => keep(row)));
      if (this.op === 'update' && violatesChecks(this.payload ?? {}, false)) {
        return checkViolation;
      }
      if (this.op === 'update') {
        // occasions_update_own_active: archived rows are never updated.
        affected = matching
          .filter((row) => row.archived_at === null)
          .map((row) => {
            const updated = {
              ...row,
              ...this.payload,
              updated_at: '2026-10-23T00:00:00.000Z',
              version: row.version + 1, // bump_version trigger; client value ignored
            };
            rows.set(row.id, updated);
            return updated;
          });
      } else {
        affected = matching;
      }
    }

    if (this.orders.length > 0) {
      affected = [...affected].sort((a, b) => {
        for (const order of this.orders) {
          const result = compare(a, b, order);
          if (result !== 0) return result;
        }
        return 0;
      });
    }
    if (this.op === 'select') affected = affected.slice(0, Math.min(this.max, maxRows));

    if (this.expectOne) {
      return affected.length === 1
        ? { data: strip(affected[0]!), error: null, status: 200 }
        : { data: null, error: { code: 'PGRST116', message: '0 rows' }, status: 406 };
    }
    return { data: affected.map(strip), error: null, status: 200 };
  }

  then<T1 = Result, T2 = never>(
    onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }
}

/** 006 T006: `transactions` is answered by its own fake (suites routing every other table here). */
const from = jest.fn((table: 'occasions' | 'transactions') =>
  table === 'transactions' ? fakeTransactions.supabase.from(table) : occasionsTable());

const occasionsTable = () => ({
  select: (_columns?: string) => new Query('select'),
  insert: (payload: Payload) => new Query('insert', payload),
  update: (payload: Payload) => {
    updates.push({ columns: Object.keys(payload) });
    return new Query('update', payload);
  },
});

export const fakeOccasions = {
  supabase: { from },
  rows,
  updates,
  /** Signed-in user for the next calls (RLS owner). */
  signInAs(userId: string) {
    currentUser = userId;
  },
  /** Makes the next request fail without reaching the table (see `fakeFailures.ts`). */
  failNext(failure: Failure) {
    nextFailure = failure;
  },
  /** The next write is applied, then its response is lost (`status: 0`). */
  applyThenDrop() {
    dropNext = true;
  },
  /** Another device updates `id` (version +1), bypassing this client. */
  bumpBehind(id: string, fields: Payload = {}) {
    const row = rows.get(id)!;
    rows.set(id, { ...row, ...fields, version: row.version + 1, last_op_id: 'other-device' });
  },
  /** PostgREST `max_rows`: every select page is silently cut to `n` rows (006 F9/R8). */
  setMaxRows(n: number) {
    maxRows = n;
  },
  /** Seeds a row as if it already existed for `userId`; later seeds are newer. */
  seed(row: Partial<StoredRow> & { title: string }) {
    idCounter += 1;
    const stored: StoredRow = {
      id: `occasion-${idCounter}`,
      type: 'wedding',
      occasion_date: null,
      notes: null,
      archived_at: null,
      created_at: createdAt(idCounter),
      updated_at: createdAt(idCounter),
      user_id: currentUser,
      version: 1,
      last_op_id: null,
      ...row,
    };
    rows.set(stored.id, stored);
    return stored;
  },
  reset() {
    rows.clear();
    updates.length = 0;
    currentUser = 'user-a';
    nextFailure = null;
    dropNext = false;
    maxRows = Infinity;
    idCounter = 0;
    from.mockClear();
  },
};
