import { QueryClient, QueryObserver } from '@tanstack/react-query';

import {
  occasionDetailQueryOptions,
  occasionsErrorKey,
  occasionTransactionCount,
} from '@/features/occasions/useOccasions';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';

/** T033 — View an occasion's details (spec.md US3, FR-020–FR-022), against the occasions fake. */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeOccasionsBackend').fakeOccasions.supabase,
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

beforeEach(() => {
  fakeOccasions.reset();
});

describe('occasion details (US3)', () => {
  it('an active occasion loads with its fields and 0 linked transactions', async () => {
    const row = fakeOccasions.seed({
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
    expect(occasionTransactionCount(row.id)).toBe(0);
  });

  it('an archived occasion still loads (stays resolvable, FR-022)', async () => {
    const row = fakeOccasions.seed({ title: 'قديمة', archived_at: '2026-10-20T00:00:00Z' });
    const result = await loadDetail(row.id);
    expect(result.data?.archivedAt).toBe('2026-10-20T00:00:00Z');
  });

  it.each([
    ['an unknown id', () => 'occasion-missing'],
    ['another user’s occasion', () => fakeOccasions.seed({ title: 'غريب', user_id: 'user-b' }).id],
  ])('%s → errors.notFound', async (_case, id) => {
    const result = await loadDetail(id());
    expect(result.isError).toBe(true);
    expect(occasionsErrorKey(result.error)).toBe('errors.notFound');
  });

  it('a network failure → errors.network', async () => {
    const row = fakeOccasions.seed({ title: 'فرح' });
    fakeOccasions.failNext('network');
    const result = await loadDetail(row.id);
    expect(occasionsErrorKey(result.error)).toBe('errors.network');
  });
});
