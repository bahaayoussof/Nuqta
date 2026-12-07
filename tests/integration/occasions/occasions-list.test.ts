import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { filterOccasions } from '@/features/occasions/search';
import { occasionsErrorKey, occasionsListQueryOptions } from '@/features/occasions/useOccasions';
import { occasionCountsQueryOptions } from '@/features/transactions/queries';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T029 — Browse and search occasions (spec.md US2). Since 004 (T027) against the local account
 * store: no request is made; the repository keeps the former server order.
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

const load = () => newClient().fetchQuery(occasionsListQueryOptions);

let local: LocalHarness;

beforeEach(async () => {
  fakeOccasions.reset();
  local = await openLocalHarness();
});

afterEach(() => {
  local.close();
  expect(fakeOccasions.supabase.from).not.toHaveBeenCalled();
});

describe('browse occasions (US2)', () => {
  it('excludes archived records and other accounts’ records', async () => {
    const other = await openLocalHarness('user-b');
    await other.seedOccasion({ title: 'غريب' });
    local.activate();
    await local.seedOccasion({ title: 'فرح إسلام' });
    await local.seedOccasion({ title: 'قديمة', archived_at: '2026-10-20T00:00:00Z' });
    expect((await load()).map((item) => item.title)).toEqual(['فرح إسلام']);
    other.db.close();
  });

  it('orders newest date first, then undated (newest created first)', async () => {
    await local.seedOccasion({ title: 'بدون تاريخ قديم' });
    await local.seedOccasion({ title: 'يونيو', occasion_date: '2025-06-15' });
    await local.seedOccasion({ title: 'بدون تاريخ جديد' });
    await local.seedOccasion({ title: 'يوليو', occasion_date: '2025-07-12' });
    expect((await load()).map((item) => item.title)).toEqual([
      'يوليو',
      'يونيو',
      'بدون تاريخ جديد',
      'بدون تاريخ قديم',
    ]);
  });

  it('search narrows by title, keeping the list order', async () => {
    await local.seedOccasion({ title: 'فرح إسلام', occasion_date: '2025-06-15' });
    await local.seedOccasion({ title: 'سبوع ندى' });
    await local.seedOccasion({ title: 'عيد ميلاد إسلام', occasion_date: '2025-07-12' });
    const list = await load();
    expect(filterOccasions(list, 'اسلام').map((item) => item.title)).toEqual([
      'عيد ميلاد إسلام',
      'فرح إسلام',
    ]);
    expect(filterOccasions(list, 'خطوبة')).toEqual([]);
  });

  it('an empty account loads []', async () => {
    expect(await load()).toEqual([]);
  });

  it('every record has a linked-transaction count of 0 (real data, no transactions yet)', async () => {
    await local.seedOccasion({ title: 'أ' });
    await local.seedOccasion({ title: 'ب' });
    // 005 T049: counts from the `occasionCounts()` query.
    const counts = await new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } }).fetchQuery(
      occasionCountsQueryOptions,
    );
    for (const occasion of await load()) expect(counts.get(occasion.id) ?? 0).toBe(0);
  });

  it('a failed load exposes errors.generic and retry refetches successfully', async () => {
    await local.seedOccasion({ title: 'فرح إسلام' });
    jest.spyOn(local.store, 'list').mockRejectedValueOnce(new Error('io'));

    // Not subscribed: no automatic fetch, so the first refetch is the one that fails.
    const observer = new QueryObserver(newClient(), occasionsListQueryOptions);
    const failed = await observer.refetch();
    expect(failed.isError).toBe(true);
    expect(occasionsErrorKey(failed.error)).toBe('errors.generic');

    // `useOccasions().retry` is this refetch.
    const retried = await observer.refetch();
    expect(retried.isError).toBe(false);
    expect(retried.data?.map((item) => item.title)).toEqual(['فرح إسلام']);
  });

  // SC-002 smoke guard, not a benchmark.
  it('searching 200 loaded occasions is correct and fast', async () => {
    for (let i = 0; i < 200; i += 1) {
      await local.seedOccasion({ title: i % 10 === 0 ? `فرح إسلام ${i}` : `مناسبة ${i}` });
    }
    const list = await load();
    expect(list).toHaveLength(200);

    const started = performance.now();
    const matches = filterOccasions(list, 'اسلام');
    const elapsed = performance.now() - started;

    expect(matches).toHaveLength(20);
    expect(matches.every((item) => item.title.startsWith('فرح إسلام'))).toBe(true);
    expect(elapsed).toBeLessThan(50);
  });
});
