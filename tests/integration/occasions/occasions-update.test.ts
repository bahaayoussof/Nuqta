import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { occasionFormOptions, type OccasionFormValues } from '@/features/occasions/schemas';
import {
  occasionDetailQueryOptions,
  occasionsErrorKey,
  occasionsListQueryOptions,
  saveOccasionMutationOptions,
} from '@/features/occasions/useOccasions';
import type { OccasionInput } from '@/types/occasions';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T036 — Edit an occasion (spec.md US4, FR-015–FR-019). Since 004 (T027) against the local account
 * store: no request is made; only the changed fields are queued.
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

async function resolveForm(values: OccasionFormValues) {
  return occasionFormOptions.resolver(values, undefined, {
    fields: {},
    shouldUseNativeValidation: false,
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

describe('edit an occasion (US4)', () => {
  it('title/type change is stored and invalidates the list and the details', async () => {
    const row = await local.seedOccasion({ title: 'فرح', occasion_date: '2025-07-12' });
    const queryClient = newClient();
    await queryClient.fetchQuery(occasionsListQueryOptions);
    await queryClient.fetchQuery(occasionDetailQueryOptions(row.id));

    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    const occasion = await observer.mutate({
      id: row.id,
      input: { title: 'خطوبة كريم', type: 'engagement', date: '2025-07-12', notes: null },
    });

    expect(occasion).toMatchObject({ id: row.id, title: 'خطوبة كريم', type: 'engagement' });
    expect(await local.store.list('occasion')).toHaveLength(1);
    expect(JSON.parse((await local.outbox())[0]!.payload)).toEqual({
      title: 'خطوبة كريم',
      type: 'engagement',
    });
    expect(queryClient.getQueryState(occasionsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    expect(
      queryClient.getQueryState(occasionDetailQueryOptions(row.id).queryKey)?.isInvalidated,
    ).toBe(true);
  });

  it('clearing the date and notes stores null', async () => {
    const row = await local.seedOccasion({
      title: 'فرح',
      occasion_date: '2025-07-12',
      notes: 'قاعة',
    });
    const parsed = await resolveForm({ title: 'فرح', type: 'wedding', date: '', notes: '  ' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    await observer.mutate({ id: row.id, input: parsed.values as OccasionInput });
    expect(await local.store.get('occasion', row.id)).toMatchObject({
      occasion_date: null,
      notes: null,
    });
  });

  it('a new date re-sorts the list', async () => {
    const first = await local.seedOccasion({ title: 'أ', occasion_date: '2025-07-12' });
    await local.seedOccasion({ title: 'ب', occasion_date: '2025-06-15' });
    const queryClient = newClient();
    const titles = async () =>
      (await queryClient.fetchQuery(occasionsListQueryOptions)).map((item) => item.title);
    expect(await titles()).toEqual(['أ', 'ب']);

    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    await observer.mutate({
      id: first.id,
      input: { title: 'أ', type: 'wedding', date: '2025-01-01', notes: null },
    });
    expect(await titles()).toEqual(['ب', 'أ']);
  });

  it('an empty title is rejected by the schema before anything is saved', async () => {
    const parsed = await resolveForm({ title: '  ', type: 'wedding', date: '', notes: '' });
    expect(parsed.errors).toMatchObject({ title: { message: 'form.titleRequired' } });
    expect(await local.outbox()).toEqual([]);
  });

  it('an archived occasion → errors.notFound, unchanged', async () => {
    const row = await local.seedOccasion({ title: 'قديمة', archived_at: '2026-10-20T00:00:00Z' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    const error = await observer
      .mutate({ id: row.id, input: { title: 'جديد', type: 'other', date: null, notes: null } })
      .catch((caught: unknown) => caught);
    expect(occasionsErrorKey(error)).toBe('errors.notFound');
    expect((await local.store.get('occasion', row.id))?.title).toBe('قديمة');
    expect(await local.outbox()).toEqual([]);
  });
});
