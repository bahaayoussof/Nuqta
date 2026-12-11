/**
 * In-memory stand-in for `supabase.from('transactions')` (006 T005, ADR-020: Jest mocks, no real
 * project), on the `fakePersonsBackend.ts` pattern. Mirrors 0010/0011: client id on insert
 * (duplicate → `23505`), composite FKs to the same user's person/occasion (unknown or other-user →
 * `23503`), the check constraints (`23514`), `version` server-owned (starts 1, +1 per update, client
 * value ignored), archived rows never updatable (G22), other users' rows invisible.
 * PostgREST paging: `order`, `gt`, `limit` and a `maxRows` cap that silently truncates (F9/R8).
 */

import { fakeOccasions } from './fakeOccasionsBackend';
import {
  duplicateKey,
  type Failure,
  failureResult,
  type Result,
  rlsViolation,
} from './fakeFailures';
import { fakePersons } from './fakePersonsBackend';

export type TransactionServerRow = {
  id: string;
  person_id: string;
  occasion_id: string | null;
  direction: 'RECEIVED' | 'PAID';
  amount_minor: number;
  transaction_date: string;
  note: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
  last_op_id: string | null;
};
type StoredRow = TransactionServerRow & { user_id: string };
type Payload = Partial<StoredRow>;
type Filter = (row: StoredRow) => boolean;

const rows = new Map<string, StoredRow>();
let currentUser = 'user-a';
let nextFailure: Failure | null = null;
let failAfter = 0;
let ignoreCursor = false;
let dropNext = false;
let maxRows = Infinity;
let idCounter = 0;
/** Each update request: its column set and the `eq` / `is` filters it carried (C1). */
const updates: {
  id?: string;
  columns: string[];
  eq: Record<string, unknown>;
  is: Record<string, null>;
}[] = [];
/** Every request, in order (`select` pages included). */
const requests: {
  op: 'select' | 'insert' | 'update';
  gt?: string;
  gte?: string;
  limit?: number;
}[] = [];

const strip = ({ user_id: _owner, ...row }: StoredRow): TransactionServerRow => row;

const checkViolation: Result = {
  data: null,
  error: { code: '23514', message: 'check violation' },
  status: 400,
};
const fkViolation: Result = {
  data: null,
  error: { code: '23503', message: 'insert or update violates foreign key constraint' },
  status: 409,
};

function violatesChecks(p: Payload, isInsert: boolean): boolean {
  if (
    (isInsert || p.direction !== undefined) &&
    p.direction !== 'RECEIVED' &&
    p.direction !== 'PAID'
  )
    return true;
  if (isInsert || p.amount_minor !== undefined) {
    const a = p.amount_minor;
    if (typeof a !== 'number' || !Number.isInteger(a) || a < 1 || a > 1_000_000_000) return true;
  }
  if ((isInsert || p.transaction_date !== undefined) && !p.transaction_date) return true;
  if (isInsert && !p.person_id) return true;
  const n = p.note;
  return n != null && (n === '' || n !== n.trim() || n.length > 500);
}

/** Composite FKs `(person_id, user_id)` / `(occasion_id, user_id)`; null occasion = no check. */
function violatesFks(p: Payload, owner: string): boolean {
  if (p.person_id !== undefined && fakePersons.rows.get(p.person_id)?.user_id !== owner)
    return true;
  return p.occasion_id != null && fakeOccasions.rows.get(p.occasion_id)?.user_id !== owner;
}

class Query implements PromiseLike<Result> {
  private filters: Filter[] = [(row) => row.user_id === currentUser];
  private orderBy: keyof StoredRow | null = null;
  private max = Infinity;
  private expectOne = false;

  constructor(
    private readonly op: 'select' | 'insert' | 'update',
    private readonly payload?: Payload,
  ) {
    requests.push({ op });
  }

  select(_columns?: string) {
    return this;
  }

  eq(column: keyof StoredRow, value: unknown) {
    this.filters.push((row) => row[column] === value);
    if (this.op === 'update') {
      const u = updates.at(-1)!;
      u.eq[column] = value;
      if (column === 'id') u.id = value as string;
    }
    return this;
  }

  is(column: keyof StoredRow, value: null) {
    this.filters.push((row) => row[column] === value);
    if (this.op === 'update') updates.at(-1)!.is[column] = value;
    return this;
  }

  gt(column: keyof StoredRow, value: string) {
    if (!ignoreCursor) this.filters.push((row) => String(row[column]) > value);
    requests.at(-1)!.gt = value;
    return this;
  }

  /** Incremental pull: rows whose timestamp is at or after `value` (compared as times). */
  gte(column: keyof StoredRow, value: string) {
    this.filters.push((row) => Date.parse(String(row[column])) >= Date.parse(value));
    requests.at(-1)!.gte = value;
    return this;
  }

  order(column: keyof StoredRow) {
    this.orderBy = column;
    return this;
  }

  limit(n: number) {
    this.max = n;
    requests.at(-1)!.limit = n;
    return this;
  }

  single() {
    this.expectOne = true;
    return this;
  }

  private run(): Result {
    if (nextFailure && failAfter > 0) {
      failAfter -= 1;
    } else if (nextFailure) {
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
    const p = this.payload ?? {};
    if (this.op === 'insert') {
      if (p.user_id !== undefined && p.user_id !== currentUser) return rlsViolation;
      if (violatesChecks(p, true) || p.archived_at != null) return checkViolation;
      idCounter += 1;
      const id = p.id ?? `transaction-${idCounter}`;
      if (rows.has(id)) return duplicateKey; // primary key spans all owners
      if (violatesFks(p, currentUser)) return fkViolation;
      const row: StoredRow = {
        id,
        person_id: p.person_id!,
        occasion_id: p.occasion_id ?? null,
        direction: p.direction!,
        amount_minor: p.amount_minor!,
        transaction_date: p.transaction_date!,
        note: p.note ?? null,
        archived_at: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
        user_id: currentUser,
        version: 1,
        last_op_id: p.last_op_id ?? null,
      };
      rows.set(id, row);
      affected = [row];
    } else {
      const matching = [...rows.values()].filter((row) => this.filters.every((keep) => keep(row)));
      if (this.op === 'update') {
        if (violatesChecks(p, false)) return checkViolation;
        const active = matching.filter((row) => row.archived_at === null); // G22
        if (active.some((row) => violatesFks(p, row.user_id))) return fkViolation;
        affected = active.map((row) => {
          const { version: _ignored, ...changes } = p;
          const updated = {
            ...row,
            ...changes,
            updated_at: '2026-12-02T00:00:00.000Z',
            version: row.version + 1,
          };
          rows.set(row.id, updated);
          return updated;
        });
      } else {
        affected = matching;
        if (this.orderBy) {
          const col = this.orderBy;
          affected.sort((a, b) =>
            String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0,
          );
        }
        affected = affected.slice(0, Math.min(this.max, maxRows));
      }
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

const from = jest.fn((_table: 'transactions') => ({
  select: (_columns?: string) => new Query('select'),
  insert: (payload: Payload) => new Query('insert', payload),
  update: (payload: Payload) => {
    updates.push({ columns: Object.keys(payload), eq: {}, is: {} });
    return new Query('update', payload);
  },
}));

export const fakeTransactions = {
  supabase: { from },
  rows,
  updates,
  requests,
  /** Signed-in user for the next calls (RLS owner). */
  signInAs(userId: string) {
    currentUser = userId;
  },
  /** Makes the request after `skip` more requests fail without reaching the table. */
  failNext(failure: Failure, skip = 0) {
    nextFailure = failure;
    failAfter = skip;
  },
  /** A misbehaving server that ignores `gt` (every page restarts from the first row). */
  ignoreCursor() {
    ignoreCursor = true;
  },
  /** The next write is applied, then its response is lost (`status: 0`). */
  applyThenDrop() {
    dropNext = true;
  },
  /** PostgREST `max_rows`: every select page is silently cut to `n` rows. */
  setMaxRows(n: number) {
    maxRows = n;
  },
  /** Another device updates `id` (version +1), bypassing this client. */
  bumpBehind(id: string, fields: Payload = {}) {
    const row = rows.get(id)!;
    rows.set(id, { ...row, ...fields, version: row.version + 1, last_op_id: 'other-device' });
  },
  /** Seeds a row as if it already existed (no FK check — the test owns consistency). */
  seed(row: Partial<StoredRow> & { person_id: string }) {
    idCounter += 1;
    const stored: StoredRow = {
      id: `transaction-${idCounter}`,
      occasion_id: null,
      direction: 'RECEIVED',
      amount_minor: 100,
      transaction_date: '2026-12-01',
      note: null,
      archived_at: null,
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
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
    requests.length = 0;
    currentUser = 'user-a';
    nextFailure = null;
    failAfter = 0;
    ignoreCursor = false;
    dropNext = false;
    maxRows = Infinity;
    idCounter = 0;
    from.mockClear();
  },
};
