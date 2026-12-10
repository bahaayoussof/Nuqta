// Local data reads are cached until something invalidates them: opening a details screen again
// shows the cache instead of re-reading the record, the balances and every transaction. Every
// write path invalidates what it changed, so an invalidated read is re-read on its next use.
import { QueryClient } from '@tanstack/react-query';

import { personDetailQueryOptions } from '@/features/persons/usePersons';
import {
  balancesQueryOptions,
  transactionsListQueryOptions,
} from '@/features/transactions/queries';
import * as personsRepository from '@/services/persons/personsRepository';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('@/services/persons/personsRepository', () => ({
  ...jest.requireActual('@/services/persons/personsRepository'),
  getPerson: jest.fn(async (id: string) => ({ id, name: 'Huda' })),
}));
jest.mock('@/services/transactions/transactionsRepository', () => ({
  ...jest.requireActual('@/services/transactions/transactionsRepository'),
  listActiveTransactions: jest.fn(async () => []),
  personBalances: jest.fn(async () => new Map()),
}));

const PERSON = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';

test('a details screen opened again reads nothing until a write invalidates it', async () => {
  const queryClient = new QueryClient();
  const open = () =>
    Promise.all([
      queryClient.fetchQuery(personDetailQueryOptions(PERSON)),
      queryClient.fetchQuery(balancesQueryOptions),
      queryClient.fetchQuery(transactionsListQueryOptions),
    ]);

  await open();
  await open();
  await open();
  expect(personsRepository.getPerson).toHaveBeenCalledTimes(1);
  expect(transactionsRepository.personBalances).toHaveBeenCalledTimes(1);
  expect(transactionsRepository.listActiveTransactions).toHaveBeenCalledTimes(1);

  // What a saved transaction invalidates (afterTransactionWrite): the transactions and persons.
  await queryClient.invalidateQueries({ queryKey: ['transactions'] });
  await queryClient.invalidateQueries({ queryKey: ['persons'] });
  await open();
  expect(personsRepository.getPerson).toHaveBeenCalledTimes(2);
  expect(transactionsRepository.personBalances).toHaveBeenCalledTimes(2);
  expect(transactionsRepository.listActiveTransactions).toHaveBeenCalledTimes(2);
  queryClient.clear();
});
