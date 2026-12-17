// 005 T046 (US2): the Independent Test sequence through the query/mutation options the screens
// use; one derived balance feeds list row, chips, sheet and details (FR-013); FR-030 tones; archived
// person keeps its balance; Occasion Details list and counts follow every write (US2 #5).
import { QueryClient } from '@tanstack/react-query';

import { amountRole as rowRole, statusTone as rowTone } from '@/design-system/PersonRow';
import { countByStatus, filterPersons, statusDot } from '@/features/persons/search';
import {
  archivePersonMutationOptions,
  personsListQueryOptions,
  toPersonListItems,
} from '@/features/persons/usePersons';
import { balancesQueryOptions, occasionCountsQueryOptions } from '@/features/transactions/queries';
import {
  archiveTransactionMutationOptions,
  saveTransactionMutationOptions,
  transactionsListQueryOptions,
} from '@/features/transactions/useTransactions';
import type { TransactionInput } from '@/types/transactions';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

let local: LocalHarness;
let qc: QueryClient;
let personId: string;
let occasionId: string;

beforeEach(async () => {
  local = await openLocalHarness();
  personId = (await local.seedPerson({ name: 'محمد' })).id;
  occasionId = (await local.seedOccasion({ title: 'فرح' })).id;
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, staleTime: Infinity } } });
});

afterEach(() => local.close());

const save = (over: Partial<TransactionInput>, id?: string) =>
  saveTransactionMutationOptions(qc).mutationFn({
    id,
    input: {
      direction: 'RECEIVED',
      amountMinor: 100000,
      personId,
      occasionId,
      date: '2026-12-01',
      note: null,
      ...over,
    },
  });

/** Runs a mutation the way useMutation does: fn, then its onSuccess invalidation. */
async function run<T>(
  opts: { mutationFn: (v: T) => Promise<unknown>; onSuccess: () => unknown },
  v: T,
) {
  await opts.mutationFn(v);
  await opts.onSuccess();
}

/** What every screen reads, from the (possibly cached) queries. */
async function screens() {
  const [persons, balances, list, counts] = await Promise.all([
    qc.fetchQuery(personsListQueryOptions),
    qc.fetchQuery(balancesQueryOptions),
    qc.fetchQuery(transactionsListQueryOptions),
    qc.fetchQuery(occasionCountsQueryOptions),
  ]);
  const items = toPersonListItems(persons, 'ar', balances);
  return {
    row: items.find((p) => p.id === personId),
    chips: countByStatus(items),
    details: balances.get(personId),
    personHistory: list.filter((t) => t.personId === personId).map((t) => t.amountMinor),
    occasionHistory: list.filter((t) => t.occasionId === occasionId).map((t) => t.amountMinor),
    occasionCount: counts.get(occasionId) ?? 0,
    items,
  };
}

test('Independent Test: 1 000 − 400 → 600 owed; delete 400 → 1 000; pay 1 500 → 500 owed to me', async () => {
  const saveOpts = saveTransactionMutationOptions(qc);
  await screens(); // warm caches: later reads must be refreshed by invalidation, not by luck
  await run(saveOpts, {
    input: {
      direction: 'RECEIVED',
      amountMinor: 100000,
      personId,
      occasionId,
      date: '2026-12-01',
      note: null,
    },
  });
  const paid = await save({ direction: 'PAID', amountMinor: 40000, date: '2026-12-02' });
  await saveOpts.onSuccess();

  let s = await screens();
  expect(s.row).toMatchObject({ balanceMinor: 60000n, status: 'positive' });
  expect(s.details).toEqual({ balanceMinor: 60000n, status: 'positive' });
  expect(s.chips.positive).toBe(1);
  expect(filterPersons(s.items, '', 'positive').map((p) => p.id)).toEqual([personId]);
  expect(s.personHistory).toEqual([40000, 100000]); // newest first
  expect(s.occasionHistory).toEqual([40000, 100000]);
  expect(s.occasionCount).toBe(2);
  expect(rowTone[s.row!.status]).toBe('paid'); // عليك in red

  await run(archiveTransactionMutationOptions(qc), paid.id);
  s = await screens();
  expect(s.details).toEqual({ balanceMinor: 100000n, status: 'positive' });
  expect(s.occasionHistory).toEqual([100000]);
  expect(s.occasionCount).toBe(1);

  await run(saveOpts, {
    input: {
      direction: 'PAID',
      amountMinor: 150000,
      personId,
      occasionId: null,
      date: '2026-12-03',
      note: null,
    },
  });
  s = await screens();
  expect(s.row).toMatchObject({ balanceMinor: -50000n, status: 'negative' });
  expect(s.chips.negative).toBe(1);
  expect(rowTone[s.details!.status]).toBe('received'); // عنده in green
  expect(s.occasionCount).toBe(1); // no-occasion transaction does not count
});

test('editing a transaction moves it between occasions and updates counts', async () => {
  const other = (await local.seedOccasion({ title: 'عزاء' })).id;
  const tx = await save({});
  await screens();
  await run(saveTransactionMutationOptions(qc), {
    id: tx.id,
    input: {
      direction: 'RECEIVED',
      amountMinor: 100000,
      personId,
      occasionId: other,
      date: '2026-12-01',
      note: null,
    },
  });
  const counts = await qc.fetchQuery(occasionCountsQueryOptions);
  expect(counts.get(occasionId) ?? 0).toBe(0);
  expect(counts.get(other)).toBe(1);
});

test('FR-030: positive → paid, negative → received, settled neutral, never warning', () => {
  expect(rowTone).toEqual({ positive: 'paid', negative: 'received', settled: 'neutral' });
  expect(rowRole).toEqual({ positive: 'paid', negative: 'received', settled: 'textMuted' });
  expect(['positive', 'negative', 'settled', 'all'].map((v) => statusDot(v as never))).toEqual([
    'paid',
    'received',
    'neutral',
    undefined,
  ]);
});

test('a deleted person whose transactions were kept keeps name and balance', async () => {
  await save({ direction: 'PAID', amountMinor: 2500 });
  await run(archivePersonMutationOptions(qc), { id: personId, keepTransactions: true });
  const [balances, list] = await Promise.all([
    qc.fetchQuery(balancesQueryOptions),
    qc.fetchQuery(transactionsListQueryOptions),
  ]);
  expect(balances.get(personId)).toEqual({ balanceMinor: -2500n, status: 'negative' });
  expect(list[0].personName).toBe('محمد');
});

test('a person deleted with their transactions leaves the balances and the list', async () => {
  await save({ direction: 'PAID', amountMinor: 2500 });
  await run(archivePersonMutationOptions(qc), { id: personId, keepTransactions: false });
  const [balances, list] = await Promise.all([
    qc.fetchQuery(balancesQueryOptions),
    qc.fetchQuery(transactionsListQueryOptions),
  ]);
  expect(balances.get(personId)).toBeUndefined();
  expect(list).toEqual([]);
});
