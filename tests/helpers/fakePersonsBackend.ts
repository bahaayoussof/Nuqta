/**
 * In-memory stand-in for `supabase.from('persons')` (ADR-020: Jest mocks, no real project). Rows are
 * scoped like the real RLS policies (contracts/rls-policies.md): another user's rows are invisible,
 * archived rows are not updatable, and `user_id` comes from the signed-in user (a payload naming
 * another owner is rejected like `with check`).
 * Results use postgrest-js shapes: `{ data, error, status }`, `status: 0` when the request never
 * reached the backend, `PGRST116` when `.single()` finds no row.
 */

import type { PersonRow } from '@/services/persons/personsRepository';

import { duplicateKey, type Failure, failureResult, type Result, rlsViolation } from './fakeFailures';
import { fakeTransactions } from './fakeTransactionsBackend';

/** `version` / `last_op_id`: migration 0008 (004) — the server bumps `version` on every update. */
type StoredRow = PersonRow & { user_id: string; version: number; last_op_id: string | null };
type Payload = Partial<StoredRow>;

const rows = new Map<string, StoredRow>();
let currentUser = 'user-a';
let nextFailure: Failure | null = null;
let dropNext = false;
let maxRows = Infinity;
let idCounter = 0;
/** Column set of each update request, in order (004: updates send only changed fields). */
const updates: { id?: string; columns: string[] }[] = [];

const strip = ({ user_id: _owner, ...row }: StoredRow): PersonRow => row;

/** `persons_relationship_check` / `persons_notes_check` (0005): null, or trimmed 1–max chars. */
const badText = (value: string | null | undefined, max: number) =>
  value != null && (value === '' || value !== value.trim() || value.length > max);

const violatesTextChecks = (payload: Payload) =>
  badText(payload.relationship, 50) || badText(payload.notes, 500);

const checkViolation: Result = {
  data: null,
  error: { code: '23514', message: 'check violation' },
  status: 400,
};

class Query implements PromiseLike<Result> {
  private filters: ((row: StoredRow) => boolean)[] = [(row) => row.user_id === currentUser];
  private orderBy: keyof StoredRow | null = null;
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

  /** 006 T006: PostgREST keyset paging (`order('id')`, `gt('id', x)`, `limit(n)`). */
  order(column: keyof StoredRow) {
    this.orderBy = column;
    return this;
  }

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
      if (
        !payload.name ||
        payload.name !== payload.name.trim() ||
        payload.name.length > 100 ||
        (payload.phone != null && !/^\+?[0-9]{7,15}$/.test(payload.phone)) ||
        violatesTextChecks(payload) ||
        payload.archived_at != null
      ) {
        return checkViolation;
      }
      idCounter += 1;
      const id = payload.id ?? `person-${idCounter}`;
      if (rows.has(id)) return duplicateKey; // primary key spans all owners
      const row: StoredRow = {
        id,
        name: payload.name,
        phone: payload.phone ?? null,
        relationship: payload.relationship ?? null,
        notes: payload.notes ?? null,
        archived_at: null,
        created_at: '2026-10-20T00:00:00Z',
        updated_at: '2026-10-20T00:00:00Z',
        user_id: currentUser,
        version: 1,
        last_op_id: payload.last_op_id ?? null,
      };
      rows.set(row.id, row);
      affected = [row];
    } else {
      const matching = [...rows.values()].filter((row) => this.filters.every((keep) => keep(row)));
      if (this.op === 'update' && violatesTextChecks(this.payload ?? {})) {
        return checkViolation;
      }
      if (this.op === 'update') {
        // persons_update_own_active: archived rows are never updated.
        affected = matching
          .filter((row) => row.archived_at === null)
          .map((row) => {
            const updated = {
              ...row,
              ...this.payload,
              updated_at: '2026-10-21T00:00:00Z',
              version: row.version + 1, // bump_version trigger; client value ignored
            };
            rows.set(row.id, updated);
            return updated;
          });
      } else {
        affected = matching;
        if (this.orderBy) {
          const col = this.orderBy;
          affected.sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0));
        }
        affected = affected.slice(0, Math.min(this.max, maxRows)); // max_rows truncates silently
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

/**
 * 006 T006: `transactions` is answered by its own fake, so suites whose mock routes every
 * non-occasions table here keep working once the pull reads `transactions`.
 */
const from = jest.fn((table: 'persons' | 'transactions') =>
  table === 'transactions' ? fakeTransactions.supabase.from(table) : personsTable());

const personsTable = () => ({
  select: (_columns?: string) => new Query('select'),
  insert: (payload: Payload) => new Query('insert', payload),
  update: (payload: Payload) => {
    updates.push({ columns: Object.keys(payload) });
    return new Query('update', payload);
  },
});

export const fakePersons = {
  supabase: { from },
  rows,
  updates,
  /** Signed-in user for the next calls (RLS owner); the transactions fake follows (006). */
  signInAs(userId: string) {
    currentUser = userId;
    fakeTransactions.signInAs(userId);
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
  /** Seeds a row as if it already existed for `userId`. */
  seed(row: Partial<StoredRow> & { name: string; user_id?: string }) {
    idCounter += 1;
    const stored: StoredRow = {
      id: `person-${idCounter}`,
      phone: null,
      relationship: null,
      notes: null,
      archived_at: null,
      created_at: '2026-10-20T00:00:00Z',
      updated_at: '2026-10-20T00:00:00Z',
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
    fakeTransactions.reset(); // transactions reference persons: never outlive them
  },
};
