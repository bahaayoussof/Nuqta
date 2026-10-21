import { MutationObserver, QueryClient } from '@tanstack/react-query';

import {
  archivePersonMutationOptions,
  personDetailQueryOptions,
  personsErrorKey,
  personsListQueryOptions,
  savePersonMutationOptions,
} from '@/features/persons/usePersons';
import * as personsRepository from '@/services/persons/personsRepository';

import { fakePersons } from '../../helpers/fakePersonsBackend';

/**
 * T052 — Delete (archive) a person (spec.md US5, FR-021, ADR-012), against the in-memory persons
 * fake (ADR-020).
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakePersonsBackend').fakePersons.supabase,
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
  fakePersons.reset();
});

describe('delete (archive) a person (US5)', () => {
  it('sets archivedAt and drops the person from the list; details still resolve (FR-021)', async () => {
    const row = fakePersons.seed({ name: 'محمد' });
    fakePersons.seed({ name: 'أحمد' });
    const queryClient = newClient();
    expect(await queryClient.fetchQuery(personsListQueryOptions)).toHaveLength(2);

    const observer = new MutationObserver(queryClient, archivePersonMutationOptions(queryClient));
    await observer.mutate(row.id);

    expect(fakePersons.rows.get(row.id)?.archived_at).not.toBeNull();
    expect(queryClient.getQueryState(personsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    const list = await queryClient.fetchQuery(personsListQueryOptions);
    expect(list.map((person) => person.name)).toEqual(['أحمد']);

    const archived = await queryClient.fetchQuery(personDetailQueryOptions(row.id));
    expect(archived.archivedAt).not.toBeNull();
  });

  it('archiving again or editing an archived person → not_found', async () => {
    const row = fakePersons.seed({ name: 'محمد' });
    const queryClient = newClient();
    const archive = new MutationObserver(queryClient, archivePersonMutationOptions(queryClient));
    await archive.mutate(row.id);

    const again = await archive.mutate(row.id).catch((caught: unknown) => caught);
    expect(personsErrorKey(again)).toBe('errors.notFound');

    const save = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const edit = await save
      .mutate({ id: row.id, input: { name: 'جديد', phone: null } })
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(edit)).toBe('errors.notFound');
  });

  it('a person of another user cannot be archived', async () => {
    const row = fakePersons.seed({ name: 'غريب', user_id: 'user-b' });
    const error = await personsRepository.archivePerson(row.id).catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.notFound');
    expect(fakePersons.rows.get(row.id)?.archived_at).toBeNull();
  });

  it('a network failure maps to errors.network and changes nothing', async () => {
    const row = fakePersons.seed({ name: 'محمد' });
    fakePersons.failNext('network');
    const error = await personsRepository.archivePerson(row.id).catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.network');
    expect(fakePersons.rows.get(row.id)?.archived_at).toBeNull();
  });

  it('the repository exports no delete or restore function', () => {
    const names = Object.keys(personsRepository);
    expect(names.filter((name) => /delete|remove|restore|unarchive/i.test(name))).toEqual([]);
  });
});
