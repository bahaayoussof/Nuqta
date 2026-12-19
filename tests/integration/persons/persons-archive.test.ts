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

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

/**
 * T052 — Delete a person (spec.md US5). Real deletion: the row goes for good, and the person's
 * transactions always go with it. There is no "person only" delete any more; persons that an
 * older build hid that way (name only) still resolve, and go once their last transaction does.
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

let local: LocalHarness;

beforeEach(async () => {
  local = await openLocalHarness();
});

afterEach(() => {
  local.close();
});

/** A transaction saved earlier on this device (written straight to its table). */
async function seedTransaction(personId: string, amount = 50000): Promise<string> {
  const id = jest.requireActual('node:crypto').randomUUID() as string;
  await local.db.runAsync(
    `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor, transaction_date, note, archived_at, created_at, updated_at)
     VALUES (?, ?, NULL, 'RECEIVED', ?, '2026-11-30', 'نقطة', NULL, '2026-11-30T00:00:00Z', '2026-11-30T00:00:00Z')`,
    [id, personId, amount],
  );
  return id;
}

const deletedIds = async () =>
  (await local.db.getAllAsync<{ id: string }>('SELECT id FROM deleted_records ORDER BY id')).map(
    (r) => r.id,
  );

describe('delete a person for good (US5)', () => {
  it('a person with no transactions: the row goes, only a marker stays, and it no longer loads', async () => {
    const row = await local.seedPerson({ name: 'محمد', phone: '0100', notes: 'جار' });
    await local.seedPerson({ name: 'أحمد' });
    const queryClient = newClient();
    expect(await queryClient.fetchQuery(personsListQueryOptions)).toHaveLength(2);

    const observer = new MutationObserver(queryClient, archivePersonMutationOptions(queryClient));
    await observer.mutate({ id: row.id });

    expect(await local.store.get('person', row.id)).toBeNull();
    expect(await deletedIds()).toEqual([row.id]);
    expect((await local.writes()).map((op) => op.kind)).toEqual(['delete']);
    expect(queryClient.getQueryState(personsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
    const list = await queryClient.fetchQuery(personsListQueryOptions);
    expect(list.map((person) => person.name)).toEqual(['أحمد']);
    const details = await queryClient
      .fetchQuery(personDetailQueryOptions(row.id))
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(details)).toBe('errors.notFound');
  });

  it('delete with transactions: the person and every transaction of theirs go', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    const other = await local.seedPerson({ name: 'أحمد' });
    const t1 = await seedTransaction(row.id);
    const t2 = await seedTransaction(row.id);
    const kept = await seedTransaction(other.id);

    await personsRepository.archivePerson(row.id);

    expect(await local.store.get('person', row.id)).toBeNull();
    expect(await local.store.get('transaction', t1)).toBeNull();
    expect(await local.store.get('transaction', t2)).toBeNull();
    expect(await local.store.get('transaction', kept)).not.toBeNull();
    expect(await deletedIds()).toEqual([row.id, t1, t2].sort());
    expect((await local.store.balances()).get(row.id)).toBeUndefined();
  });

  it('a person an older build hid by name only: transactions stay under the name until the last one goes', async () => {
    const row = await local.seedPerson({
      name: 'محمد',
      phone: '0100',
      relationship: 'جار',
      notes: 'سر',
    });
    const t1 = await seedTransaction(row.id, 70000);
    const before = (await local.store.balances()).get(row.id);

    // The state an older build's «delete the person only» left; the app no longer offers it.
    await local.store.remove('person', row.id, { keepTransactions: true });

    const kept = await local.store.get('person', row.id);
    expect(kept).toMatchObject({ name: 'محمد', phone: null, relationship: null, notes: null });
    expect(kept?.archived_at).toEqual(expect.any(String));
    expect(await local.store.get('transaction', t1)).not.toBeNull();
    expect((await local.store.balances()).get(row.id)).toEqual(before);
    const names = await local.store.listTransactionsWithNames();
    expect(names.map((t) => t.person_name)).toEqual(['محمد']);
    expect(await deletedIds()).toEqual([]);
    // Not in the list any more.
    expect((await personsRepository.listActivePersons()).map((p) => p.id)).not.toContain(row.id);

    // Its last kept transaction deleted: the name goes too.
    await local.store.remove('transaction', t1);
    expect(await local.store.get('person', row.id)).toBeNull();
    expect(await deletedIds()).toEqual([row.id, t1].sort());
  });

  it('refreshes only persons and transactions, and does not wait for the refresh', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    await seedTransaction(row.id);
    const queryClient = newClient();
    await queryClient.fetchQuery(personsListQueryOptions);
    // Another feature's cached query: the delete leaves it alone.
    queryClient.setQueryData(['backup', 'state'], 'linked');
    const observer = new MutationObserver(queryClient, archivePersonMutationOptions(queryClient));
    await observer.mutate({ id: row.id });

    expect(queryClient.getQueryData(personsListQueryOptions.queryKey)).toEqual([]);
    expect(queryClient.getQueryState(['backup', 'state'])?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(personsListQueryOptions.queryKey)?.isInvalidated).toBe(true);
  });

  it('deleting again or editing a deleted person → not_found', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    await seedTransaction(row.id);
    const queryClient = newClient();
    const archive = new MutationObserver(queryClient, archivePersonMutationOptions(queryClient));
    await archive.mutate({ id: row.id });

    const again = await archive.mutate({ id: row.id }).catch((caught: unknown) => caught);
    expect(personsErrorKey(again)).toBe('errors.notFound');

    const save = new MutationObserver(queryClient, savePersonMutationOptions(queryClient));
    const edit = await save
      .mutate({ id: row.id, input: { name: 'جديد', phone: null } as PersonInput })
      .catch((caught: unknown) => caught);
    expect(personsErrorKey(edit)).toBe('errors.notFound');
    expect(await local.writes()).toHaveLength(1);
  });

  it("a person of another account cannot be deleted from this account's store", async () => {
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
    jest.spyOn(local.store, 'remove').mockRejectedValueOnce(new LocalStoreError('storage_full'));
    const error = await personsRepository.archivePerson(row.id).catch((caught: unknown) => caught);
    expect(personsErrorKey(error)).toBe('errors.storageFull');
    expect((await local.store.get('person', row.id))?.archived_at).toBeNull();
  });

  it('the repository delete has no "keep the transactions" option', async () => {
    const row = await local.seedPerson({ name: 'محمد' });
    const t1 = await seedTransaction(row.id);
    // An old caller passing the removed option still deletes the transactions.
    await (personsRepository.archivePerson as (id: string, o?: unknown) => Promise<void>)(row.id, {
      keepTransactions: true,
    });
    expect(await local.store.get('person', row.id)).toBeNull();
    expect(await local.store.get('transaction', t1)).toBeNull();
    expect(await deletedIds()).toEqual([row.id, t1].sort());
  });

  it('the repository exports no delete or restore function', () => {
    const names = Object.keys(personsRepository);
    expect(names.filter((name) => /delete|remove|restore|unarchive/i.test(name))).toEqual([]);
  });
});
