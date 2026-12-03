import { MutationObserver, QueryClient } from '@tanstack/react-query';

import {
  archiveOccasionMutationOptions,
  occasionDetailQueryOptions,
  occasionsErrorKey,
  occasionsListQueryOptions,
} from '@/features/occasions/useOccasions';
import { LocalStoreError } from '@/services/local/db';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T038 — Delete (archive) an occasion (spec.md US5, FR-022/FR-022a). Since 004 (T027) against the
 * local account store: no request is made; the archive is queued for sync.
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
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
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

describe('delete (archive) an occasion (US5)', () => {
  it('archive sets archived_at, the list drops it, and it still loads by id', async () => {
    const row = await local.seedOccasion({ title: 'فرح إسلام' });
    const queryClient = newClient();
    await queryClient.fetchQuery(occasionsListQueryOptions);

    const observer = new MutationObserver(queryClient, archiveOccasionMutationOptions(queryClient));
    await observer.mutate(row.id);

    expect((await local.store.get('occasion', row.id))?.archived_at).not.toBeNull();
    expect((await local.outbox()).map((op) => op.kind)).toEqual(['archive']);
    expect(queryClient.getQueryState(occasionsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    expect(await queryClient.fetchQuery(occasionsListQueryOptions)).toEqual([]);
    const details = await queryClient.fetchQuery(occasionDetailQueryOptions(row.id));
    expect(details.archivedAt).not.toBeNull();
  });

  it('archiving again → errors.notFound (one-way, no restore)', async () => {
    const row = await local.seedOccasion({ title: 'فرح' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, archiveOccasionMutationOptions(queryClient));
    await observer.mutate(row.id);
    const error = await observer.mutate(row.id).catch((caught: unknown) => caught);
    expect(occasionsErrorKey(error)).toBe('errors.notFound');
  });

  it('a full device → errors.storageFull, record unchanged', async () => {
    const row = await local.seedOccasion({ title: 'فرح' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, archiveOccasionMutationOptions(queryClient));
    jest.spyOn(local.store, 'writeChange').mockRejectedValueOnce(new LocalStoreError('storage_full'));
    const error = await observer.mutate(row.id).catch((caught: unknown) => caught);
    expect(occasionsErrorKey(error)).toBe('errors.storageFull');
    expect((await local.store.get('occasion', row.id))?.archived_at).toBeNull();
  });

  it('another account’s occasion (in its own store) → errors.notFound, unchanged', async () => {
    const other = await openLocalHarness('user-b');
    const row = await other.seedOccasion({ title: 'غريب' });
    local.activate();
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, archiveOccasionMutationOptions(queryClient));
    const error = await observer.mutate(row.id).catch((caught: unknown) => caught);
    expect(occasionsErrorKey(error)).toBe('errors.notFound');
    expect((await other.store.get('occasion', row.id))?.archived_at).toBeNull();
    other.db.close();
  });
});
