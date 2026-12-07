import { QueryClient } from '@tanstack/react-query';

import { personDetailQueryOptions, personsErrorKey } from '@/features/persons/usePersons';
import { balancesQueryOptions, transactionsListQueryOptions } from '@/features/transactions/queries';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T039 — View a person's details (spec.md US3, FR-021). Since 004 (T027) against the local account
 * store: no request is made.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakePersonsBackend').fakePersons.supabase,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

function newClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
}

let local: LocalHarness;

beforeEach(async () => {
  fakePersons.reset();
  local = await openLocalHarness();
});

afterEach(() => {
  local.close();
  expect(fakePersons.supabase.from).not.toHaveBeenCalled();
});

describe('person details (US3)', () => {
  it('returns an own active person', async () => {
    const row = await local.seedPerson({ name: 'محمد', phone: '01012345678' });
    const person = await newClient().fetchQuery(personDetailQueryOptions(row.id));
    expect(person).toMatchObject({
      id: row.id,
      name: 'محمد',
      phone: '01012345678',
      archivedAt: null,
    });
  });

  it('still returns an own archived person (FR-021)', async () => {
    const row = await local.seedPerson({ name: 'محمد', archived_at: '2026-10-21T00:00:00Z' });
    const person = await newClient().fetchQuery(personDetailQueryOptions(row.id));
    expect(person.archivedAt).toBe('2026-10-21T00:00:00Z');
  });

  it("another account's person (in its own store) → not_found", async () => {
    const other = await openLocalHarness('user-b');
    const row = await other.seedPerson({ name: 'غريب' });
    local.activate();
    const error = await newClient()
      .fetchQuery(personDetailQueryOptions(row.id))
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.notFound');
    other.db.close();
  });

  it('a missing id → not_found', async () => {
    const error = await newClient()
      .fetchQuery(personDetailQueryOptions('person-missing'))
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.notFound');
  });

  it('balance comes from real transactions only: 0 / settled, empty history', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    // 005 T049: real `balances()` / transactions queries; none recorded → settled, empty history.
    const qc = newClient();
    expect((await qc.fetchQuery(balancesQueryOptions)).get(row.id)).toBeUndefined();
    const history = (await qc.fetchQuery(transactionsListQueryOptions)).filter((t) => t.personId === row.id);
    expect(history).toEqual([]);
  });
});
