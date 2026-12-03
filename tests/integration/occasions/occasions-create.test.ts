import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { occasionFormOptions, type OccasionFormValues } from '@/features/occasions/schemas';
import {
  occasionsErrorKey,
  occasionsListQueryOptions,
  saveOccasionMutationOptions,
} from '@/features/occasions/useOccasions';
import { guardedMutate } from '@/features/persons/usePersons';
import { LocalStoreError } from '@/services/local/db';
import type { OccasionInput } from '@/types/occasions';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T025 — Add an occasion (spec.md US1). Since 004 (T027) against the local account store: no
 * request is made; the change is queued for sync.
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
  // gcTime Infinity: no garbage-collection timers left running after the suite.
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

async function resolveForm(values: Partial<OccasionFormValues>) {
  return occasionFormOptions.resolver(
    { ...occasionFormOptions.defaultValues, ...values },
    undefined,
    { fields: {}, shouldUseNativeValidation: false },
  );
}

const minimal: OccasionInput = { title: 'فرح إسلام', type: 'wedding', date: null, notes: null };

let local: LocalHarness;
const stored = () => local.store.list('occasion');

beforeEach(async () => {
  fakeOccasions.reset();
  local = await openLocalHarness();
});

afterEach(() => {
  local.close();
  expect(fakeOccasions.supabase.from).not.toHaveBeenCalled();
});

describe('add an occasion (US1)', () => {
  it('title + type only → stored with date and notes null; the list then contains it', async () => {
    const parsed = await resolveForm({ title: ' فرح إسلام ', type: 'wedding' });
    expect(parsed.values).toEqual(minimal);

    const queryClient = newClient();
    expect(await queryClient.fetchQuery(occasionsListQueryOptions)).toEqual([]);
    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    const occasion = await observer.mutate({ input: parsed.values as OccasionInput });

    expect(occasion).toMatchObject({ ...minimal, archivedAt: null });
    expect(await stored()).toHaveLength(1);
    expect((await local.outbox()).map((op) => op.kind)).toEqual(['create']);
    const list = await queryClient.fetchQuery(occasionsListQueryOptions);
    expect(list.map((item) => item.title)).toEqual(['فرح إسلام']);
  });

  it('with a date and notes → both stored', async () => {
    const parsed = await resolveForm({
      title: 'خطوبة كريم',
      type: 'engagement',
      date: '2025-07-12',
      notes: ' قاعة النيل\nالساعة 8 ',
    });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    const occasion = await observer.mutate({ input: parsed.values as OccasionInput });
    expect(occasion).toMatchObject({ date: '2025-07-12', notes: 'قاعة النيل\nالساعة 8' });
    expect((await stored())[0]?.occasion_date).toBe('2025-07-12');
  });

  it('the type must be chosen: an unselected type is rejected before anything is saved', async () => {
    const parsed = await resolveForm({ title: 'فرح' });
    expect(parsed.errors).toMatchObject({ type: { message: 'form.typeRequired' } });
    expect(await local.outbox()).toEqual([]);
  });

  it('the same title twice creates two separate occasions (FR-003)', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    await observer.mutate({ input: minimal });
    await observer.mutate({ input: minimal });
    expect(await stored()).toHaveLength(2);
  });

  it('a full device maps to errors.storageFull, stores nothing and keeps the values', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    jest.spyOn(local.store, 'writeChange').mockRejectedValueOnce(new LocalStoreError('storage_full'));
    const error = await observer.mutate({ input: minimal }).catch((caught: unknown) => caught);

    expect(occasionsErrorKey(error)).toBe('errors.storageFull');
    expect(observer.getCurrentResult().variables).toEqual({ input: minimal });
    expect(await stored()).toHaveLength(0);

    await observer.mutate({ input: minimal });
    expect(await stored()).toHaveLength(1);
  });

  it('a second submit while the save is pending does not create a second occasion', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    const variables = { input: minimal };
    const tap = () =>
      guardedMutate(
        {
          isPending: observer.getCurrentResult().isPending,
          mutate: (v: typeof variables) => void observer.mutate(v),
        },
        variables,
      );

    tap();
    tap(); // same tick: the first save is already pending

    while (observer.getCurrentResult().isPending) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(await stored()).toHaveLength(1);
  });

  it("success invalidates ['occasions'] and never ['persons']", async () => {
    const queryClient = newClient();
    queryClient.setQueryData(['persons', 'list'], []);
    await queryClient.fetchQuery(occasionsListQueryOptions);

    const observer = new MutationObserver(queryClient, saveOccasionMutationOptions(queryClient));
    await observer.mutate({ input: minimal });

    expect(queryClient.getQueryState(occasionsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['persons', 'list'])?.isInvalidated).toBe(false);
  });
});
