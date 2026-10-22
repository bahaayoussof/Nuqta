import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { personFormOptions } from '@/features/persons/schemas';
import {
  guardedMutate,
  personsErrorKey,
  personsListQueryOptions,
  savePersonMutationOptions,
  toPersonListItems,
} from '@/features/persons/usePersons';
import type { PersonFormValues } from '@/features/persons/schemas';
import type { PersonInput } from '@/types/persons';

import { fakePersons } from '../../helpers/fakePersonsBackend';

/**
 * T026 — Add a person (spec.md US1, FR-001/003/005/015/016), against the in-memory persons fake
 * (ADR-020): no real project, no rendered screen.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakePersonsBackend').fakePersons.supabase,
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

async function resolveForm(values: Partial<PersonFormValues>) {
  return personFormOptions.resolver({ ...personFormOptions.defaultValues, ...values }, undefined, {
    fields: {},
    shouldUseNativeValidation: false,
  });
}

async function listNames(queryClient: QueryClient) {
  const persons = await queryClient.fetchQuery(personsListQueryOptions);
  return toPersonListItems(persons, 'ar').map((item) => item.name);
}

beforeEach(() => {
  fakePersons.reset();
});

describe('add a person (US1)', () => {
  it('a valid input creates one row, and the list then contains it', async () => {
    const queryClient = newClient();
    expect(await listNames(queryClient)).toEqual([]);

    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const person = await observer.mutate({ input: { name: 'محمد', phone: null } });

    expect(person).toMatchObject({ name: 'محمد', phone: null, archivedAt: null });
    expect(fakePersons.rows.size).toBe(1);
    // onSuccess invalidated ['persons'], so the next read refetches.
    expect(queryClient.getQueryState(personsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    expect(await listNames(queryClient)).toEqual(['محمد']);
  });

  it('a duplicate name creates a second, separate person (ADR-017)', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ input: { name: 'محمد', phone: null } });
    await observer.mutate({ input: { name: 'محمد', phone: '01012345678' } });

    expect(fakePersons.rows.size).toBe(2);
    expect(await listNames(queryClient)).toEqual(['محمد', 'محمد']);
  });

  it('every new person has balance 0 / settled (derived, no transactions yet)', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ input: { name: 'محمد', phone: null } });

    const persons = await queryClient.fetchQuery(personsListQueryOptions);
    expect(toPersonListItems(persons, 'ar')[0]).toMatchObject({
      balanceMinor: 0,
      status: 'settled',
    });
  });

  it('an empty phone field is stored as null', async () => {
    const parsed = await resolveForm({ name: ' محمد ', phone: '   ' });
    expect(parsed.values).toEqual({ name: 'محمد', phone: null, relationship: null, notes: null });

    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ input: parsed.values as PersonInput });
    expect([...fakePersons.rows.values()][0]?.phone).toBeNull();
  });

  it('relationship and notes are stored trimmed, notes keep their line breaks (T075)', async () => {
    const parsed = await resolveForm({
      name: 'سارة',
      relationship: '  صديق مقرب ',
      notes: ' من أيام الجامعة.\nباقي له نقطة فرح. ',
    });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const person = await observer.mutate({ input: parsed.values as PersonInput });

    expect(person).toMatchObject({
      relationship: 'صديق مقرب',
      notes: 'من أيام الجامعة.\nباقي له نقطة فرح.',
    });
    const details = await queryClient.fetchQuery(personsListQueryOptions);
    expect(details[0]).toMatchObject({ relationship: 'صديق مقرب' });
  });

  it('an invalid name or phone is rejected by the form before any request', async () => {
    const emptyName = await resolveForm({ name: '  ', phone: '' });
    expect(emptyName.errors).toMatchObject({ name: { message: 'form.nameRequired' } });

    const badPhone = await resolveForm({ name: 'محمد', phone: '12ab' });
    expect(badPhone.errors).toMatchObject({ phone: { message: 'form.phoneInvalid' } });

    expect(fakePersons.supabase.from).not.toHaveBeenCalled();
  });

  it.each([
    ['network', 'errors.network'],
    ['server_error', 'errors.generic'],
  ] as const)('a %s failure maps to %s and keeps the submitted values', async (failure, key) => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const input = { name: 'محمد', phone: '01012345678' };

    fakePersons.failNext(failure);
    const error = await observer.mutate({ input }).catch((caught: unknown) => caught);

    expect(personsErrorKey(error)).toBe(key);
    expect(observer.getCurrentResult().variables).toEqual({ input });
    expect(fakePersons.rows.size).toBe(0);

    // Retry with the same values succeeds (FR-015).
    await observer.mutate({ input });
    expect(fakePersons.rows.size).toBe(1);
  });

  it('a second submit while the save is pending does not create a second person (FR-016)', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const variables = { input: { name: 'محمد', phone: null } };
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
    expect(fakePersons.rows.size).toBe(1);
  });
});
