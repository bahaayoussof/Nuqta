import { QueryClient, QueryObserver } from '@tanstack/react-query';

import {
  personsErrorKey,
  personsListQueryOptions,
  toPersonListItems,
} from '@/features/persons/usePersons';

import { fakePersons } from '../../helpers/fakePersonsBackend';

/**
 * T034 — Browse persons (spec.md US2), against the in-memory persons fake (ADR-020): no real
 * project, no rendered screen.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakePersonsBackend').fakePersons.supabase,
}));

function newClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
}

async function listNames(language: string) {
  const persons = await newClient().fetchQuery(personsListQueryOptions);
  return toPersonListItems(persons, language).map((item) => item.name);
}

beforeEach(() => {
  fakePersons.reset();
});

describe('browse persons (US2)', () => {
  it('excludes archived rows', async () => {
    fakePersons.seed({ name: 'محمد' });
    fakePersons.seed({ name: 'سارة', archived_at: '2026-10-20T00:00:00Z' });
    expect(await listNames('ar')).toEqual(['محمد']);
  });

  it("excludes another user's rows", async () => {
    fakePersons.seed({ name: 'محمد' });
    fakePersons.seed({ name: 'سارة', user_id: 'user-b' });
    expect(await listNames('ar')).toEqual(['محمد']);
  });

  it('orders by localeCompare for the active language', async () => {
    for (const name of ['يوسف', 'أحمد', 'بسمة']) fakePersons.seed({ name });
    expect(await listNames('ar')).toEqual(
      ['يوسف', 'أحمد', 'بسمة'].sort((a, b) => a.localeCompare(b, 'ar')),
    );

    fakePersons.reset();
    for (const name of ['zoe', 'Adam', 'beth']) fakePersons.seed({ name });
    expect(await listNames('en')).toEqual(['Adam', 'beth', 'zoe']);
  });

  it('a failed load exposes the error and retry refetches successfully', async () => {
    fakePersons.seed({ name: 'محمد' });
    fakePersons.failNext('network');

    // Not subscribed: no automatic fetch, so the first refetch is the one that fails.
    const observer = new QueryObserver(newClient(), personsListQueryOptions);
    const failed = await observer.refetch();
    expect(failed.isError).toBe(true);
    expect(personsErrorKey(failed.error)).toBe('errors.network');

    // `usePersons().retry` is this refetch.
    const retried = await observer.refetch();
    expect(retried.isError).toBe(false);
    expect(retried.data?.map((person) => person.name)).toEqual(['محمد']);
  });
});
