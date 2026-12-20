// usePersonsPage: a next page is never read while the pages refetch (after a save, a new search or
// a new filter). TanStack's default would cancel that refetch, keep the stale pages and append a
// page read against changed data, skipping or repeating rows.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { personsKeys, usePersonsPage } from '@/features/persons/usePersons';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), navigate: jest.fn() }) }));

let local: LocalHarness;
let qc: QueryClient;
let renderer: ReactTestRenderer | null = null;
let current: ReturnType<typeof usePersonsPage>;
let params: Parameters<typeof usePersonsPage>[0] = { query: '', filter: 'all' };

function Probe({ onRender }: { onRender: (r: ReturnType<typeof usePersonsPage>) => void }) {
  const result = usePersonsPage(params);
  useEffect(() => onRender(result));
  return null;
}

const tree = () => (
  <QueryClientProvider client={qc}>
    <Probe
      onRender={(r) => {
        current = r;
      }}
    />
  </QueryClientProvider>
);

beforeEach(async () => {
  local = await openLocalHarness();
  for (let i = 0; i < 60; i++) {
    await local.seedPerson({ name: `شخص ${String(i).padStart(2, '0')}` });
  }
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, staleTime: Infinity } } });
  params = { query: '', filter: 'all' };
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
  qc.clear();
  local.close();
});

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

async function until(check: () => boolean) {
  for (let i = 0; i < 100 && !check(); i++) await settle();
  expect(check()).toBe(true);
}

const ids = () => current.persons.map((p) => p.id);

test('fetchNextPage waits while the pages are refetching', async () => {
  await act(async () => {
    renderer = create(tree());
  });
  await until(() => current.persons.length === 50);

  await act(async () => {
    const refetch = qc.invalidateQueries({ queryKey: personsKeys.pages });
    await Promise.resolve();
    current.fetchNextPage();
    await refetch;
  });
  await settle();

  // The refetch finished on its own: one fresh page, nothing appended to it mid-refetch.
  expect(ids()).toHaveLength(50);
  expect(new Set(ids()).size).toBe(50);

  // Once settled, the next page loads as usual.
  await act(async () => current.fetchNextPage());
  await until(() => current.persons.length === 60);
  expect(new Set(ids()).size).toBe(60);
});

test('a new search keeps the rows and the chips on screen until its first page lands', async () => {
  await act(async () => {
    renderer = create(tree());
  });
  await until(() => current.persons.length === 50);

  params = { query: 'لا أحد', filter: 'all' };
  act(() => renderer?.update(tree()));

  // No spinner (the chips render only when not loading): the old rows stay meanwhile.
  expect(current.loading).toBe(false);
  expect(current.persons).toHaveLength(50);
  await until(() => current.persons.length === 0);
  expect(current.loading).toBe(false);
});
