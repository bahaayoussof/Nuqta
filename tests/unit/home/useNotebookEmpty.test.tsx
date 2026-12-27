// Zaki, Dec 27: Home offers the import only while the notebook holds nothing at all.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useNotebookEmpty } from '@/features/home/useNotebookEmpty';
import * as occasionsRepository from '@/services/occasions/occasionsRepository';
import * as personsRepository from '@/services/persons/personsRepository';
import * as transactionsRepository from '@/services/transactions/transactionsRepository';

let tree: ReactTestRenderer | null = null;

afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

async function read(persons: number, transactions: number, occasions: number) {
  jest
    .spyOn(personsRepository, 'countPersonsByStatus')
    .mockResolvedValue({ all: persons, positive: 0, negative: 0, settled: persons });
  jest
    .spyOn(transactionsRepository, 'countTransactionsByDirection')
    .mockResolvedValue({ all: transactions, RECEIVED: transactions, PAID: 0 });
  jest.spyOn(occasionsRepository, 'countActiveOccasions').mockResolvedValue(occasions);
  const seen: boolean[] = [];
  function Probe() {
    seen.push(useNotebookEmpty());
    return null;
  }
  const client = new QueryClient();
  await act(async () => {
    tree = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  // React Query hands the results over on a later tick.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  return seen;
}

test('nothing saved yet: empty, but not before the counts are read', async () => {
  const seen = await read(0, 0, 0);
  expect(seen[0]).toBe(false);
  expect(seen.at(-1)).toBe(true);
});

test.each([
  ['a person', 1, 0, 0],
  ['a transaction', 0, 1, 0],
  ['an occasion', 0, 0, 1],
])('with %s it is not empty', async (_what, persons, transactions, occasions) => {
  expect((await read(persons, transactions, occasions)).at(-1)).toBe(false);
});
