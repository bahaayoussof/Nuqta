import { QueryClient, QueryObserver } from '@tanstack/react-query';

import {
  personsErrorKey,
  personsListQueryOptions,
  toPersonListItems,
} from '@/features/persons/usePersons';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T034 — Browse persons (spec.md US2). Since 004 (T027) against the local account store: no
 * request is made.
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

async function listNames(language: string) {
  const persons = await newClient().fetchQuery(personsListQueryOptions);
  return toPersonListItems(persons, language).map((item) => item.name);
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

describe('browse persons (US2)', () => {
  it('excludes archived records', async () => {
    await local.seedPerson({ name: 'محمد' });
    await local.seedPerson({ name: 'سارة', archived_at: '2026-10-20T00:00:00Z' });
    expect(await listNames('ar')).toEqual(['محمد']);
  });

  it("excludes another account's records (they live in that account's store)", async () => {
    const other = await openLocalHarness('user-b');
    await other.seedPerson({ name: 'سارة' });
    local.activate();
    await local.seedPerson({ name: 'محمد' });
    expect(await listNames('ar')).toEqual(['محمد']);
    other.db.close();
  });

  it('orders by localeCompare for the active language', async () => {
    for (const name of ['يوسف', 'أحمد', 'بسمة']) await local.seedPerson({ name });
    expect(await listNames('ar')).toEqual(
      ['يوسف', 'أحمد', 'بسمة'].sort((a, b) => a.localeCompare(b, 'ar')),
    );

    local.close();
    local = await openLocalHarness();
    for (const name of ['zoe', 'Adam', 'beth']) await local.seedPerson({ name });
    expect(await listNames('en')).toEqual(['Adam', 'beth', 'zoe']);
  });

  it('a failed load exposes the error and retry refetches successfully', async () => {
    await local.seedPerson({ name: 'محمد' });
    jest.spyOn(local.store, 'list').mockRejectedValueOnce(new Error('io'));

    // Not subscribed: no automatic fetch, so the first refetch is the one that fails.
    const observer = new QueryObserver(newClient(), personsListQueryOptions);
    const failed = await observer.refetch();
    expect(failed.isError).toBe(true);
    expect(personsErrorKey(failed.error)).toBe('errors.generic');

    // `usePersons().retry` is this refetch.
    const retried = await observer.refetch();
    expect(retried.isError).toBe(false);
    expect(retried.data?.map((person) => person.name)).toEqual(['محمد']);
  });
});
