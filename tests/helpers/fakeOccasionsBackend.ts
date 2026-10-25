/**
 * In-memory stand-in for `supabase.from('occasions')` (ADR-020: Jest mocks, no real project),
 * modeled on `fakePersonsBackend.ts`. Rows are scoped like the real RLS policies
 * (contracts/rls-policies.md): another user's rows are invisible, archived rows are not updatable,
 * and `user_id` comes from the signed-in user, never the payload. Results use postgrest-js shapes:
 * `{ data, error, status }`, `status: 0` when the request never reached the backend, `PGRST116`
 * when `.single()` finds no row. `.order()` supports `ascending` and `nullsFirst` like PostgREST.
 */

import type { OccasionRow } from '@/services/occasions/occasionsRepository';
import { OCCASION_TYPES } from '@/types/occasions';

type StoredRow = OccasionRow & { user_id: string };
type Failure = 'network' | 'server_error' | null;
type Order = { column: keyof OccasionRow; ascending: boolean; nullsFirst: boolean };

const rows = new Map<string, StoredRow>();
let currentUser = 'user-a';
let nextFailure: Failure = null;
let idCounter = 0;

interface Result {
  data: unknown;
  error: { code?: string; message: string } | null;
  status: number;
}

function failureResult(failure: Exclude<Failure, null>): Result {
  return failure === 'network'
    ? { data: null, error: { message: 'TypeError: Network request failed' }, status: 0 }
    : { data: null, error: { code: '500', message: 'internal error' }, status: 500 };
}

const strip = ({ user_id: _owner, ...row }: StoredRow): OccasionRow => row;

/** Each insert gets a later `created_at`, so "newest created first" is observable. */
const createdAt = (counter: number) => new Date(Date.UTC(2026, 9, 22, 0, 0, counter)).toISOString();

/** The 0006 check constraints: trimmed title 1–100, one of the six types, notes null or trimmed 1–500. */
const violatesChecks = (payload: Partial<OccasionRow>, isInsert: boolean) => {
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
  private expectOne = false;

  constructor(
    private readonly op: 'select' | 'insert' | 'update',
    private readonly payload?: Partial<OccasionRow>,
  ) {}

  select(_columns?: string) {
    return this;
  }

  eq(column: keyof OccasionRow, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  is(column: keyof OccasionRow, value: null) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  // PostgREST default: nulls last when ascending, first when descending.
  order(column: keyof OccasionRow, options: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    const ascending = options.ascending ?? true;
    this.orders.push({ column, ascending, nullsFirst: options.nullsFirst ?? !ascending });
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

    let affected: StoredRow[];
    if (this.op === 'insert') {
      const payload = this.payload ?? {};
      // Same checks as the table's constraints; RLS rejects a pre-archived insert.
      if (violatesChecks(payload, true) || payload.archived_at != null) {
        return checkViolation;
      }
      idCounter += 1;
      const row: StoredRow = {
        id: `occasion-${idCounter}`,
        title: payload.title!,
        type: payload.type!,
        occasion_date: payload.occasion_date ?? null,
        notes: payload.notes ?? null,
        archived_at: null,
        created_at: createdAt(idCounter),
        updated_at: createdAt(idCounter),
        user_id: currentUser,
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
            const updated = { ...row, ...this.payload, updated_at: '2026-10-23T00:00:00.000Z' };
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

const from = jest.fn((_table: 'occasions') => ({
  select: (_columns?: string) => new Query('select'),
  insert: (payload: Partial<OccasionRow>) => new Query('insert', payload),
  update: (payload: Partial<OccasionRow>) => new Query('update', payload),
}));

export const fakeOccasions = {
  supabase: { from },
  rows,
  /** Signed-in user for the next calls (RLS owner). */
  signInAs(userId: string) {
    currentUser = userId;
  },
  /** Makes the next request fail like an unreachable (`network`) or failing (`server_error`) backend. */
  failNext(failure: Exclude<Failure, null>) {
    nextFailure = failure;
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
      ...row,
    };
    rows.set(stored.id, stored);
    return stored;
  },
  reset() {
    rows.clear();
    currentUser = 'user-a';
    nextFailure = null;
    idCounter = 0;
    from.mockClear();
  },
};
