import { MutationObserver, QueryClient } from '@tanstack/react-query';

import {
  archivePersonMutationOptions,
  personDetailQueryOptions,
  personsErrorKey,
  personsListQueryOptions,
  savePersonMutationOptions,
} from '@/features/persons/usePersons';
import { LocalStoreError } from '@/services/local/db';
import * as personsRepository from '@/services/persons/personsRepository';
import type { PersonInput } from '@/types/persons';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T052 — Delete (archive) a person (spec.md US5, FR-021, ADR-012). Since 004 (T027) against the
 * local account store: no request is made; the archive is queued for sync.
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
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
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

describe('delete (archive) a person (US5)', () => {
  it('sets archivedAt and drops the person from the list; details still resolve (FR-021)', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    await local.seedPerson({ name: 'أحمد' });
    const queryClient = newClient();
    expect(await queryClient.fetchQuery(personsListQueryOptions)).toHaveLength(2);

    const observer = new MutationObserver(queryClient, archivePersonMutationOptions(queryClient));
    await observer.mutate(row.id);

    expect((await local.store.get('person', row.id))?.archived_at).not.toBeNull();
    expect((await local.outbox()).map((op) => op.kind)).toEqual(['archive']);
    expect(queryClient.getQueryState(personsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    const list = await queryClient.fetchQuery(personsListQueryOptions);
    expect(list.map((person) => person.name)).toEqual(['أحمد']);

    const archived = await queryClient.fetchQuery(personDetailQueryOptions(row.id));
    expect(archived.archivedAt).not.toBeNull();
  });

  it('archiving again or editing an archived person → not_found', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    const queryClient = newClient();
    const archive = new MutationObserver(queryClient, archivePersonMutationOptions(queryClient));
    await archive.mutate(row.id);

    const again = await archive.mutate(row.id).catch((caught: unknown) => caught);
    expect(personsErrorKey(again)).toBe('errors.notFound');

    const save = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const edit = await save
      .mutate({ id: row.id, input: { name: 'جديد', phone: null } as PersonInput })
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(edit)).toBe('errors.notFound');
    expect(await local.outbox()).toHaveLength(1);
  });

  it("a person of another account cannot be archived from this account's store", async () => {
    const other = await openLocalHarness('user-b');
    const row = await other.seedPerson({ name: 'غريب' });
    local.activate();
    const error = await personsRepository.archivePerson(row.id).catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.notFound');
    expect((await other.store.get('person', row.id))?.archived_at).toBeNull();
    other.db.close();
  });

  it('a full device maps to errors.storageFull and changes nothing', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    jest.spyOn(local.store, 'writeChange').mockRejectedValueOnce(new LocalStoreError('storage_full'));
    const error = await personsRepository.archivePerson(row.id).catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.storageFull');
    expect((await local.store.get('person', row.id))?.archived_at).toBeNull();
  });

  it('the repository exports no delete or restore function', () => {
    const names = Object.keys(personsRepository);
    expect(names.filter((name) => /delete|remove|restore|unarchive/i.test(name))).toEqual([]);
  });
});
