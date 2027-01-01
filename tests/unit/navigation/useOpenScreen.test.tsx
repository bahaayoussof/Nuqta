import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create } from 'react-test-renderer';

import { OPEN_WAIT_MS, useOpenScreen } from '@/features/navigation/useOpenScreen';
import * as repository from '@/services/transactions/transactionsRepository';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const read = jest.spyOn(repository, 'getTransaction');

let client: QueryClient;
function setup() {
  let open!: (href: string) => void;
  function Probe() {
    open = useOpenScreen();
    return null;
  }
  act(() => {
    create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  return (href: string) => act(() => open(href));
}
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  jest.useFakeTimers();
  client = new QueryClient();
  mockPush.mockClear();
  read.mockReset();
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

test('opens once the data is read, so the screen is drawn with it', async () => {
  let land!: () => void;
  read.mockReturnValue(new Promise((resolve) => (land = () => resolve({ id: 'a' } as never))));
  const open = setup();
  open('/transaction/a');
  open('/transaction/a'); // a second tap while it waits
  expect(mockPush).not.toHaveBeenCalled();
  land();
  await pass(1);
  expect(mockPush.mock.calls).toEqual([['/transaction/a']]);
  expect(client.getQueryData(['transactions', 'detail', 'a'])).toEqual({ id: 'a' });
});

test('a slow read opens the screen anyway, to show its own loading', async () => {
  read.mockReturnValue(new Promise(() => {}));
  setup()('/transaction/a');
  await pass(OPEN_WAIT_MS - 1);
  expect(mockPush).not.toHaveBeenCalled();
  await pass(1);
  expect(mockPush.mock.calls).toEqual([['/transaction/a']]);
});

test('a failed read still opens the screen', async () => {
  read.mockRejectedValue(new Error('no'));
  setup()('/transaction/a');
  await pass(1);
  expect(mockPush.mock.calls).toEqual([['/transaction/a']]);
});

test('cached data and screens with nothing to read open at once', () => {
  client.setQueryData(['transactions', 'detail', 'a'], { id: 'a' });
  const open = setup();
  open('/transaction/a');
  open('/person/new');
  open('/transaction/a/edit');
  expect(mockPush.mock.calls).toEqual([
    ['/transaction/a'],
    ['/person/new'],
    ['/transaction/a/edit'],
  ]);
  expect(read).not.toHaveBeenCalled();
});

test('the record screen reads only the pickers’ lists, no balance or count (audit Jan 1, N2)', async () => {
  const balances = jest.spyOn(repository, 'personBalances');
  const counts = jest.spyOn(repository, 'occasionTransactionCounts');
  setup()('/transaction/new');
  await pass(OPEN_WAIT_MS);
  expect(balances).not.toHaveBeenCalled();
  expect(counts).not.toHaveBeenCalled();
  expect(mockPush.mock.calls).toEqual([['/transaction/new']]);
  balances.mockRestore();
  counts.mockRestore();
});
