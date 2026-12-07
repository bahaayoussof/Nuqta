import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { occasionDetailQueryOptions, occasionsErrorKey } from '@/features/occasions/useOccasions';
import { occasionCountsQueryOptions } from '@/features/transactions/queries';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T033 — View an occasion's details (spec.md US3, FR-020–FR-022). Since 004 (T027) against the
 * local account store: no request is made.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeOccasionsBackend').fakeOccasions.supabase,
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

async function loadDetail(id: string) {
  // Not subscribed: no automatic fetch; refetch() is the one load.
  return new QueryObserver(newClient(), occasionDetailQueryOptions(id)).refetch();
}

let local: LocalHarness;

beforeEach(async () => {
  fakeOccasions.reset();
  local = await openLocalHarness();
});

afterEach(() => {
  local.close();
  expect(fakeOccasions.supabase.from).not.toHaveBeenCalled();
});

describe('occasion details (US3)', () => {
  it('an active occasion loads with its fields and 0 linked transactions', async () => {
    const row = await local.seedOccasion({
      title: 'فرح إسلام',
      occasion_date: '2025-07-12',
      notes: 'قاعة النيل',
    });
    const result = await loadDetail(row.id);
    expect(result.data).toMatchObject({
      id: row.id,
      title: 'فرح إسلام',
      type: 'wedding',
      date: '2025-07-12',
      notes: 'قاعة النيل',
      archivedAt: null,
    });
    // 005 T049: the count comes from the `occasionCounts()` query (no transactions → 0).
    const counts = await new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } }).fetchQuery(
      occasionCountsQueryOptions,
    );
    expect(counts.get(row.id) ?? 0).toBe(0);
  });

  it('an archived occasion still loads (stays resolvable, FR-022)', async () => {
    const row = await local.seedOccasion({ title: 'قديمة', archived_at: '2026-10-20T00:00:00Z' });
    const result = await loadDetail(row.id);
    expect(result.data?.archivedAt).toBe('2026-10-20T00:00:00Z');
  });

  it('an unknown id → errors.notFound', async () => {
    const result = await loadDetail('occasion-missing');
    expect(result.isError).toBe(true);
    expect(occasionsErrorKey(result.error)).toBe('errors.notFound');
  });

  it('another account’s occasion (in its own store) → errors.notFound', async () => {
    const other = await openLocalHarness('user-b');
    const row = await other.seedOccasion({ title: 'غريب' });
    local.activate();
    const result = await loadDetail(row.id);
    expect(occasionsErrorKey(result.error)).toBe('errors.notFound');
    other.db.close();
  });

  it('a local read failure → errors.generic', async () => {
    const row = await local.seedOccasion({ title: 'فرح' });
    jest.spyOn(local.store, 'get').mockRejectedValueOnce(new Error('io'));
    const result = await loadDetail(row.id);
    expect(occasionsErrorKey(result.error)).toBe('errors.generic');
  });
});
