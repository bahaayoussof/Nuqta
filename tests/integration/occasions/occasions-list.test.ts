import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { filterOccasions } from '@/features/occasions/search';
import {
  occasionsErrorKey,
  occasionsListQueryOptions,
  occasionTransactionCount,
} from '@/features/occasions/useOccasions';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';

/**
 * T029 — Browse and search occasions (spec.md US2), against the in-memory occasions fake
 * (ADR-020): no real project, no rendered screen.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeOccasionsBackend').fakeOccasions.supabase,
}));

function newClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
}

const load = () => newClient().fetchQuery(occasionsListQueryOptions);

beforeEach(() => {
  fakeOccasions.reset();
});

describe('browse occasions (US2)', () => {
  it('excludes archived rows and other users’ rows', async () => {
    fakeOccasions.seed({ title: 'فرح إسلام' });
    fakeOccasions.seed({ title: 'قديمة', archived_at: '2026-10-20T00:00:00Z' });
    fakeOccasions.seed({ title: 'غريب', user_id: 'user-b' });
    expect((await load()).map((item) => item.title)).toEqual(['فرح إسلام']);
  });

  it('orders newest date first, then undated (newest created first)', async () => {
    fakeOccasions.seed({ title: 'بدون تاريخ قديم' });
    fakeOccasions.seed({ title: 'يونيو', occasion_date: '2025-06-15' });
    fakeOccasions.seed({ title: 'بدون تاريخ جديد' });
    fakeOccasions.seed({ title: 'يوليو', occasion_date: '2025-07-12' });
    expect((await load()).map((item) => item.title)).toEqual([
      'يوليو',
      'يونيو',
      'بدون تاريخ جديد',
      'بدون تاريخ قديم',
    ]);
  });

  it('search narrows by title, keeping the server order', async () => {
    fakeOccasions.seed({ title: 'فرح إسلام', occasion_date: '2025-06-15' });
    fakeOccasions.seed({ title: 'سبوع ندى' });
    fakeOccasions.seed({ title: 'عيد ميلاد إسلام', occasion_date: '2025-07-12' });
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

  it('every row has a linked-transaction count of 0 (real data, no transactions yet)', async () => {
    fakeOccasions.seed({ title: 'أ' });
    fakeOccasions.seed({ title: 'ب' });
    for (const occasion of await load()) expect(occasionTransactionCount(occasion.id)).toBe(0);
  });

  it('a failed load exposes errors.network and retry refetches successfully', async () => {
    fakeOccasions.seed({ title: 'فرح إسلام' });
    fakeOccasions.failNext('network');

    // Not subscribed: no automatic fetch, so the first refetch is the one that fails.
    const observer = new QueryObserver(newClient(), occasionsListQueryOptions);
    const failed = await observer.refetch();
    expect(failed.isError).toBe(true);
    expect(occasionsErrorKey(failed.error)).toBe('errors.network');

    // `useOccasions().retry` is this refetch.
    const retried = await observer.refetch();
    expect(retried.isError).toBe(false);
    expect(retried.data?.map((item) => item.title)).toEqual(['فرح إسلام']);
  });

  // SC-002 smoke guard, not a benchmark.
  it('searching 200 loaded occasions is correct and fast', async () => {
    for (let i = 0; i < 200; i += 1) {
      fakeOccasions.seed({ title: i % 10 === 0 ? `فرح إسلام ${i}` : `مناسبة ${i}` });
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
