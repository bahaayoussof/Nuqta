import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { emptyPersonValues, personFormOptions } from '@/features/persons/schemas';
import {
  guardedMutate,
  personsErrorKey,
  personsListQueryOptions,
  savePersonMutationOptions,
  toPersonListItems,
} from '@/features/persons/usePersons';
import type { PersonFormValues } from '@/features/persons/schemas';
import { LocalStoreError } from '@/services/local/db';
import type { PersonInput } from '@/types/persons';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T026 — Add a person (spec.md US1, FR-001/003/005/015/016). Since 004 (T027) against the local
 * account store: no request is made; the change is queued for sync.
 */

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

async function resolveForm(values: Partial<PersonFormValues>) {
  return personFormOptions.resolver({ ...emptyPersonValues(), ...values }, undefined, {
    fields: {},
    shouldUseNativeValidation: false,
  });
}

async function listNames(queryClient: QueryClient) {
  const persons = await queryClient.fetchQuery(personsListQueryOptions);
  return toPersonListItems(persons, 'ar').map((item) => item.name);
}

let local: LocalHarness;
const stored = () => local.store.list('person');

beforeEach(async () => {
  local = await openLocalHarness();
});

afterEach(() => {
  local.close();
});

describe('add a person (US1)', () => {
  it('a valid input creates one record, and the list then contains it', async () => {
    const queryClient = newClient();
    expect(await listNames(queryClient)).toEqual([]);

    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const person = await observer.mutate({ input: { name: 'محمد', phone: null } as PersonInput });

    expect(person).toMatchObject({ name: 'محمد', phone: null, archivedAt: null });
    expect(await stored()).toHaveLength(1);
    expect((await local.writes()).map((op) => op.kind)).toEqual(['create']);
    // onSuccess invalidated ['persons'], so the next read refetches.
    expect(queryClient.getQueryState(personsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    expect(await listNames(queryClient)).toEqual(['محمد']);
  });

  it('a duplicate name creates a second, separate person (ADR-017)', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ input: { name: 'محمد', phone: null } as PersonInput });
    await observer.mutate({ input: { name: 'محمد', phone: '01012345678' } as PersonInput });

    expect(await stored()).toHaveLength(2);
    expect(await listNames(queryClient)).toEqual(['محمد', 'محمد']);
  });

  it('every new person has balance 0 / settled (derived, no transactions yet)', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ input: { name: 'محمد', phone: null } as PersonInput });

    const persons = await queryClient.fetchQuery(personsListQueryOptions);
    expect(toPersonListItems(persons, 'ar')[0]).toMatchObject({
      balanceMinor: 0n, // 005 T023: bigint balance
      status: 'settled',
    });
  });

  it('an empty phone field is stored as null', async () => {
    const parsed = await resolveForm({ name: ' محمد ', phone: '   ' });
    expect(parsed.values).toEqual({ name: 'محمد', phone: null, relationship: null, notes: null });

    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ input: parsed.values as PersonInput });
    expect((await stored())[0]?.phone).toBeNull();
  });

  it('a local number is stored in E.164', async () => {
    const parsed = await resolveForm({ name: 'محمد', phone: '010 1234-5678', phoneCountry: 'EG' });
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    await observer.mutate({ input: parsed.values as PersonInput });
    expect((await stored())[0]?.phone).toBe('+201012345678');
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

  it('an invalid name or phone is rejected by the form before anything is saved', async () => {
    const emptyName = await resolveForm({ name: '  ', phone: '' });
    expect(emptyName.errors).toMatchObject({ name: { message: 'form.nameRequired' } });

    const badPhone = await resolveForm({ name: 'محمد', phone: '12ab' });
    expect(badPhone.errors).toMatchObject({ phone: { message: 'form.phoneInvalid' } });

    const shortPhone = await resolveForm({ name: 'محمد', phone: '010123', phoneCountry: 'EG' });
    expect(shortPhone.errors).toMatchObject({ phone: { message: 'form.phoneInvalid' } });

    expect(await local.writes()).toEqual([]);
  });

  it.each([
    ['storage_full', new LocalStoreError('storage_full'), 'errors.storageFull'],
    ['an unexpected local failure', new Error('io'), 'errors.generic'],
  ] as const)('%s maps to %s and keeps the submitted values', async (_case, failure, key) => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const input = { name: 'محمد', phone: '01012345678' } as PersonInput;

    jest.spyOn(local.store, 'writeChange').mockRejectedValueOnce(failure);
    const error = await observer.mutate({ input }).catch((caught: unknown) => caught);

    expect(personsErrorKey(error)).toBe(key);
    expect(observer.getCurrentResult().variables).toEqual({ input });
    expect(await stored()).toHaveLength(0);

    // Retry with the same values succeeds (FR-015).
    await observer.mutate({ input });
    expect(await stored()).toHaveLength(1);
  });

  it('a second submit while the save is pending does not create a second person (FR-016)', async () => {
    const queryClient = newClient();
    const observer = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const variables = { input: { name: 'محمد', phone: null } as PersonInput };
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
});
