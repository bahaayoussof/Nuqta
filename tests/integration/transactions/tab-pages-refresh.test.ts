// The SQL-paged tabs read transactions too: a Persons page carries each person's balance and
// status (the chips count by status) and an Occasions page each occasion's transaction count. A
// transaction write must refresh them, and a deleted person must leave the cached pages at once.
import { QueryClient, type InfiniteData } from '@tanstack/react-query';

import { occasionsPageQueryOptions } from '@/features/occasions/useOccasions';
import {
  archivePersonMutationOptions,
  personsCountsQueryOptions,
  personsPageQueryOptions,
  withoutPerson,
} from '@/features/persons/usePersons';
import {
  archiveTransactionMutationOptions,
  saveTransactionMutationOptions,
} from '@/features/transactions/useTransactions';
import type { listPersonsPage } from '@/services/persons/personsRepository';
import type { TransactionInput } from '@/types/transactions';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

type PersonsPage = Awaited<ReturnType<typeof listPersonsPage>>;

let local: LocalHarness;
let qc: QueryClient;
let personId: string;
let occasionId: string;

const ALL = { query: '', filter: 'all' as const };

beforeEach(async () => {
  local = await openLocalHarness();
  personId = (await local.seedPerson({ name: 'محمد' })).id;
  occasionId = (await local.seedOccasion({ title: 'فرح', occasion_date: '2026-06-15' })).id;
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, staleTime: Infinity } } });
});

afterEach(() => local.close());

async function run<T>(
  opts: { mutationFn: (v: T) => Promise<unknown>; onSuccess: (data: never, v: T) => unknown },
  v: T,
) {
  const data = await opts.mutationFn(v);
  await opts.onSuccess(data as never, v);
}

const input = (over: Partial<TransactionInput> = {}): TransactionInput => ({
  direction: 'RECEIVED',
  amountMinor: 100000,
  personId,
  occasionId,
  date: '2026-12-01',
  note: null,
  ...over,
});

/** What the Persons and Occasions tabs show, read through the (cached) queries. */
async function tabs() {
  const persons = await qc.fetchInfiniteQuery(personsPageQueryOptions(ALL));
  const counts = await qc.fetchQuery(personsCountsQueryOptions);
  const occasions = await qc.fetchInfiniteQuery(occasionsPageQueryOptions({ query: '' }));
  const row = persons.pages.flatMap((p) => p.items).find((p) => p.id === personId);
  const occasion = occasions.pages.flatMap((p) => p.items).find((o) => o.id === occasionId);
  // The occasion on top comes with the first page, so it is refreshed with it.
  const { featured } = occasions.pages[0];
  expect(featured?.totalMinor).toBe(occasion?.totalMinor);
  return { status: row?.status, counts, transactionCount: occasion?.transactionCount };
}

test('saving a transaction refreshes the Persons page, its chip counts and the Occasions page', async () => {
  const before = await tabs();
  expect(before.status).toBe('settled');
  expect(before.counts.settled).toBe(1);
  expect(before.transactionCount).toBe(0);

  await run(saveTransactionMutationOptions(qc), { input: input() });

  const after = await tabs();
  expect(after.status).not.toBe('settled');
  expect(after.counts.settled).toBe(0);
  expect(after.transactionCount).toBe(1);
});

test('deleting a transaction refreshes the tabs back', async () => {
  await run(saveTransactionMutationOptions(qc), { input: input() });
  const saved = await tabs();
  expect(saved.transactionCount).toBe(1);
  const [tx] = await local.store.list('transaction');

  await run(archiveTransactionMutationOptions(qc), tx.id);

  const after = await tabs();
  expect(after.status).toBe('settled');
  expect(after.counts.settled).toBe(1);
  expect(after.transactionCount).toBe(0);
});

test('a deleted person leaves every cached Persons page at once', async () => {
  const otherId = (await local.seedPerson({ name: 'أحمد' })).id;
  await qc.fetchInfiniteQuery(personsPageQueryOptions(ALL));
  await qc.fetchInfiniteQuery(personsPageQueryOptions({ query: 'محمد', filter: 'all' }));

  const opts = archivePersonMutationOptions(qc);
  await opts.mutationFn({ id: personId });
  opts.onSuccess(undefined, { id: personId });

  // Read straight from the cache, before any refetch lands.
  for (const params of [ALL, { query: 'محمد', filter: 'all' as const }]) {
    const data = qc.getQueryData<InfiniteData<PersonsPage, number>>(
      personsPageQueryOptions(params).queryKey,
    );
    const ids = data?.pages.flatMap((p) => p.items.map((i) => i.id)) ?? [];
    expect(ids).not.toContain(personId);
  }
  const all = qc.getQueryData<InfiniteData<PersonsPage, number>>(
    personsPageQueryOptions(ALL).queryKey,
  );
  expect(all?.pages.flatMap((p) => p.items.map((i) => i.id))).toEqual([otherId]);
  expect(all?.pages[0].total).toBe(1);
});

test('withoutPerson leaves a cache without that person untouched', () => {
  const data: InfiniteData<PersonsPage, number> = {
    pages: [{ items: [], total: 0 }],
    pageParams: [0],
  };
  expect(withoutPerson(data, 'missing')).toBe(data);
});
