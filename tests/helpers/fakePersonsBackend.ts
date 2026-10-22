/**
 * In-memory stand-in for `supabase.from('persons')` (ADR-020: Jest mocks, no real project). Rows are
 * scoped like the real RLS policies (contracts/rls-policies.md): another user's rows are invisible,
 * archived rows are not updatable, and `user_id` comes from the signed-in user, never the payload.
 * Results use postgrest-js shapes: `{ data, error, status }`, `status: 0` when the request never
 * reached the backend, `PGRST116` when `.single()` finds no row.
 */

import type { PersonRow } from '@/services/persons/personsRepository';

type StoredRow = PersonRow & { user_id: string };
type Failure = 'network' | 'server_error' | null;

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

const strip = ({ user_id: _owner, ...row }: StoredRow): PersonRow => row;

/** `persons_relationship_check` / `persons_notes_check` (0005): null, or trimmed 1–max chars. */
const badText = (value: string | null | undefined, max: number) =>
  value != null && (value === '' || value !== value.trim() || value.length > max);

const violatesTextChecks = (payload: Partial<PersonRow>) =>
  badText(payload.relationship, 50) || badText(payload.notes, 500);

const checkViolation: Result = {
  data: null,
  error: { code: '23514', message: 'check violation' },
  status: 400,
};

class Query implements PromiseLike<Result> {
  private filters: ((row: StoredRow) => boolean)[] = [(row) => row.user_id === currentUser];
  private expectOne = false;

  constructor(
    private readonly op: 'select' | 'insert' | 'update',
    private readonly payload?: Partial<PersonRow>,
  ) {}

  select(_columns?: string) {
    return this;
  }

  eq(column: keyof PersonRow, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  is(column: keyof PersonRow, value: null) {
    this.filters.push((row) => row[column] === value);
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
      const row: StoredRow = {
        id: `person-${idCounter}`,
        name: payload.name,
        phone: payload.phone ?? null,
        relationship: payload.relationship ?? null,
        notes: payload.notes ?? null,
        archived_at: null,
        created_at: '2026-10-20T00:00:00Z',
        updated_at: '2026-10-20T00:00:00Z',
        user_id: currentUser,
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
            const updated = { ...row, ...this.payload, updated_at: '2026-10-21T00:00:00Z' };
            rows.set(row.id, updated);
            return updated;
          });
      } else {
        affected = matching;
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

const from = jest.fn((_table: 'persons') => ({
  select: (_columns?: string) => new Query('select'),
  insert: (payload: Partial<PersonRow>) => new Query('insert', payload),
  update: (payload: Partial<PersonRow>) => new Query('update', payload),
}));

export const fakePersons = {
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
