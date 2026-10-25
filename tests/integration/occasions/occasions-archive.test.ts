import { MutationObserver, QueryClient } from '@tanstack/react-query';

import {
  archiveOccasionMutationOptions,
  occasionDetailQueryOptions,
  occasionsErrorKey,
  occasionsListQueryOptions,
} from '@/features/occasions/useOccasions';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';

/** T038 — Delete (archive) an occasion (spec.md US5, FR-022/FR-022a), against the occasions fake. */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeOccasionsBackend').fakeOccasions.supabase,
}));

function newClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

beforeEach(() => {
  fakeOccasions.reset();
});

describe('delete (archive) an occasion (US5)', () => {
  it('archive sets archived_at, the list drops it, and it still loads by id', async () => {
    const row = fakeOccasions.seed({ title: 'فرح إسلام' });
    const queryClient = newClient();
    await queryClient.fetchQuery(occasionsListQueryOptions);

    const observer = new MutationObserver(queryClient, archiveOccasionMutationOptions(queryClient));
    await observer.mutate(row.id);

    expect(fakeOccasions.rows.get(row.id)?.archived_at).not.toBeNull();
    expect(queryClient.getQueryState(occasionsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    expect(await queryClient.fetchQuery(occasionsListQueryOptions)).toEqual([]);
    const details = await queryClient.fetchQuery(occasionDetailQueryOptions(row.id));
    expect(details.archivedAt).not.toBeNull();
  });

  it('archiving again → errors.notFound (one-way, no restore)', async () => {
    const row = fakeOccasions.seed({ title: 'فرح' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, archiveOccasionMutationOptions(queryClient));
    await observer.mutate(row.id);
    const error = await observer.mutate(row.id).catch((caught: unknown) => caught);
    expect(occasionsErrorKey(error)).toBe('errors.notFound');
  });

  it('a network failure → errors.network, row unchanged', async () => {
    const row = fakeOccasions.seed({ title: 'فرح' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, archiveOccasionMutationOptions(queryClient));
    fakeOccasions.failNext('network');
    const error = await observer.mutate(row.id).catch((caught: unknown) => caught);
    expect(occasionsErrorKey(error)).toBe('errors.network');
    expect(fakeOccasions.rows.get(row.id)?.archived_at).toBeNull();
  });

  it('another user’s occasion → errors.notFound, unchanged', async () => {
    const row = fakeOccasions.seed({ title: 'غريب', user_id: 'user-b' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, archiveOccasionMutationOptions(queryClient));
    const error = await observer.mutate(row.id).catch((caught: unknown) => caught);
    expect(occasionsErrorKey(error)).toBe('errors.notFound');
    expect(fakeOccasions.rows.get(row.id)?.archived_at).toBeNull();
  });
});
