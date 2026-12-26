import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { personFormOptions, personFormValues } from '@/features/persons/schemas';
import {
  personDetailQueryOptions,
  personsErrorKey,
  personsListQueryOptions,
  savePersonMutationOptions,
} from '@/features/persons/usePersons';
import type { PersonInput } from '@/types/persons';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T046 — Edit a person (spec.md US4, FR-014). Since 004 (T027) against the local account store:
 * no request is made; only the changed fields are queued.
 */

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

async function resolveForm(name: string, phone: string, relationship = '', notes = '') {
  return personFormOptions.resolver(
    { name, phone, phoneCountry: 'EG', relationship, notes },
    undefined,
    {
      fields: {},
      shouldUseNativeValidation: false,
    },
  );
}

let local: LocalHarness;

beforeEach(async () => {
  local = await openLocalHarness();
});

afterEach(() => {
  local.close();
});

describe('edit a person (US4)', () => {
  it('a valid update changes the record and invalidates the list and the details', async () => {
    const row = await local.seedPerson({ name: 'محمد', phone: '01012345678' });
    const queryClient = newClient();
    await queryClient.fetchQuery(personsListQueryOptions);
    await queryClient.fetchQuery(personDetailQueryOptions(row.id));

    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const person = await observer.mutate({
      id: row.id,
      input: { name: 'أحمد', phone: null } as PersonInput,
    });

    expect(person).toMatchObject({ id: row.id, name: 'أحمد', phone: null });
    expect(await local.store.list('person')).toHaveLength(1);
    expect(queryClient.getQueryState(personsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    expect(
      queryClient.getQueryState(personDetailQueryOptions(row.id).queryKey)?.isInvalidated,
    ).toBe(true);
    const details = await queryClient.fetchQuery(personDetailQueryOptions(row.id));
    expect(details.name).toBe('أحمد');
    expect(JSON.parse((await local.writes())[0]!.payload)).toEqual({ name: 'أحمد', phone: null });
  });

  it('clearing the phone stores null', async () => {
    const row = await local.seedPerson({ name: 'محمد', phone: '01012345678' });
    const parsed = await resolveForm('محمد', '');
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ id: row.id, input: parsed.values as PersonInput });
    expect((await local.store.get('person', row.id))?.phone).toBeNull();
  });

  it('a stored local number stays as it is until the person is saved, then becomes E.164', async () => {
    const row = await local.seedPerson({ name: 'محمد', phone: '01012345678' });
    expect(personFormValues({ ...row, relationship: null, notes: null })).toMatchObject({
      phone: '01012345678',
    });
    expect((await local.store.get('person', row.id))?.phone).toBe('01012345678');

    const parsed = await resolveForm('محمد', '01012345678');
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ id: row.id, input: parsed.values as PersonInput });
    expect((await local.store.get('person', row.id))?.phone).toBe('+201012345678');
  });

  it('a stored +966 number opens with Saudi Arabia selected', () => {
    expect(
      personFormValues({ name: 'خالد', phone: '+966501234567', relationship: null, notes: null })
        .phoneCountry,
    ).toBe('SA');
    expect(
      personFormValues({ name: 'خالد', phone: '+966501234567', relationship: null, notes: null })
        .phone,
    ).toBe('050 123 4567');
  });

  it('relationship and notes can be set and cleared (T075)', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));

    const set = await resolveForm('محمد', '', 'جار', 'الدور الثالث');
    await observer.mutate({ id: row.id, input: set.values as PersonInput });
    expect(await local.store.get('person', row.id)).toMatchObject({
      relationship: 'جار',
      notes: 'الدور الثالث',
    });

    const cleared = await resolveForm('محمد', '', '  ', '');
    await observer.mutate({ id: row.id, input: cleared.values as PersonInput });
    expect(await local.store.get('person', row.id)).toMatchObject({
      relationship: null,
      notes: null,
    });
  });

  it('an empty name is rejected by the schema before anything is saved', async () => {
    const parsed = await resolveForm('   ', '');
    expect(parsed.errors).toMatchObject({ name: { message: 'form.nameRequired' } });
    expect(await local.writes()).toEqual([]);
  });

  it('an archived person → not_found, unchanged', async () => {
    const row = await local.seedPerson({ name: 'محمد', archived_at: '2026-10-21T00:00:00Z' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const error = await observer
      .mutate({ id: row.id, input: { name: 'جديد', phone: null } as PersonInput })
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.notFound');
    expect((await local.store.get('person', row.id))?.name).toBe('محمد');
    expect(await local.writes()).toEqual([]);
  });

  it("another account's person (in its own store) → not_found, unchanged", async () => {
    const other = await openLocalHarness('user-b');
    const row = await other.seedPerson({ name: 'غريب' });
    local.activate();
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const error = await observer
      .mutate({ id: row.id, input: { name: 'جديد', phone: null } as PersonInput })
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.notFound');
    expect((await other.store.get('person', row.id))?.name).toBe('غريب');
    expect(await other.writes()).toEqual([]);
    other.db.close();
  });
});
