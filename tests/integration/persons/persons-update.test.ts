import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { personFormOptions } from '@/features/persons/schemas';
import {
  personDetailQueryOptions,
  personsErrorKey,
  personsListQueryOptions,
  savePersonMutationOptions,
} from '@/features/persons/usePersons';
import type { PersonInput } from '@/types/persons';

import { fakePersons } from '../../helpers/fakePersonsBackend';

/** T046 — Edit a person (spec.md US4, FR-014), against the in-memory persons fake (ADR-020). */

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

async function resolveForm(name: string, phone: string, relationship = '', notes = '') {
  return personFormOptions.resolver({ name, phone, relationship, notes }, undefined, {
    fields: {},
    shouldUseNativeValidation: false,
  });
}

beforeEach(() => {
  fakePersons.reset();
});

describe('edit a person (US4)', () => {
  it('a valid update changes the row and invalidates the list and the details', async () => {
    const row = fakePersons.seed({ name: 'محمد', phone: '01012345678' });
    const queryClient = newClient();
    await queryClient.fetchQuery(personsListQueryOptions);
    await queryClient.fetchQuery(personDetailQueryOptions(row.id));

    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const person = await observer.mutate({ id: row.id, input: { name: 'أحمد', phone: null } });

    expect(person).toMatchObject({ id: row.id, name: 'أحمد', phone: null });
    expect(fakePersons.rows.size).toBe(1);
    expect(queryClient.getQueryState(personsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    expect(
      queryClient.getQueryState(personDetailQueryOptions(row.id).queryKey)?.isInvalidated,
    ).toBe(true);
    const details = await queryClient.fetchQuery(personDetailQueryOptions(row.id));
    expect(details.name).toBe('أحمد');
  });

  it('clearing the phone stores null', async () => {
    const row = fakePersons.seed({ name: 'محمد', phone: '01012345678' });
    const parsed = await resolveForm('محمد', '');
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ id: row.id, input: parsed.values as PersonInput });
    expect(fakePersons.rows.get(row.id)?.phone).toBeNull();
  });

  it('relationship and notes can be set and cleared (T075)', async () => {
    const row = fakePersons.seed({ name: 'محمد' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));

    const set = await resolveForm('محمد', '', 'جار', 'الدور الثالث');
    await observer.mutate({ id: row.id, input: set.values as PersonInput });
    expect(fakePersons.rows.get(row.id)).toMatchObject({
      relationship: 'جار',
      notes: 'الدور الثالث',
    });

    const cleared = await resolveForm('محمد', '', '  ', '');
    await observer.mutate({ id: row.id, input: cleared.values as PersonInput });
    expect(fakePersons.rows.get(row.id)).toMatchObject({ relationship: null, notes: null });
  });

  it('an empty name is rejected by the schema before any request', async () => {
    const parsed = await resolveForm('   ', '');
    expect(parsed.errors).toMatchObject({ name: { message: 'form.nameRequired' } });
    expect(fakePersons.supabase.from).not.toHaveBeenCalled();
  });

  it.each([
    [
      'an archived row',
      () => fakePersons.seed({ name: 'محمد', archived_at: '2026-10-21T00:00:00Z' }),
    ],
    ['a row of another user', () => fakePersons.seed({ name: 'غريب', user_id: 'user-b' })],
  ])('%s → not_found, unchanged', async (_case, seed) => {
    const row = seed();
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const error = await observer
      .mutate({ id: row.id, input: { name: 'جديد', phone: null } })
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.notFound');
    expect(fakePersons.rows.get(row.id)?.name).toBe(row.name);
  });
});
