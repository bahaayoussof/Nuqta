// T022 (US1, testing-plan A1): with the backend unreachable, persons and occasions are fully usable
// through the hooks' query/mutation options against the local store; order and search unchanged.
import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { filterOccasions } from '@/features/occasions/search';
import {
  archiveOccasionMutationOptions,
  occasionDetailQueryOptions,
  occasionsListQueryOptions,
  saveOccasionMutationOptions,
} from '@/features/occasions/useOccasions';
import { filterPersons } from '@/features/persons/search';
import {
  archivePersonMutationOptions,
  personDetailQueryOptions,
  personsListQueryOptions,
  savePersonMutationOptions,
  toPersonListItems,
} from '@/features/persons/usePersons';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

const mockFrom = jest.fn(() => {
  throw new Error('network request failed'); // offline: any request would fail
});

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...(args as [])),
    auth: { getSession: async () => ({ data: { session: null }, error: null }) },
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const newClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });

let local: LocalHarness;

beforeEach(async () => {
  mockFrom.mockClear();
  local = await openLocalHarness();
});

afterEach(() => {
  local.close();
  expect(mockFrom).not.toHaveBeenCalled();
});

const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });

test('persons: create, list (alphabetical), search, get, update, archive — all offline', async () => {
  const qc = newClient();
  const save = new MutationObserver(qc, savePersonMutationOptions(qc));
  const sami = await save.mutate({ input: person('سامي') });
  await save.mutate({ input: person('أحمد') });
  await save.mutate({ input: person('محمد') });
  expect(sami).toMatchObject({ name: 'سامي', archivedAt: null });

  const list = await qc.fetchQuery(personsListQueryOptions);
  const items = toPersonListItems(list, 'ar');
  expect(items.map((p) => p.name)).toEqual(['أحمد', 'سامي', 'محمد']);
  expect(filterPersons(items, 'سام', 'all').map((p) => p.name)).toEqual(['سامي']);

  expect(await qc.fetchQuery(personDetailQueryOptions(sami.id))).toMatchObject({ name: 'سامي' });

  const edited = await save.mutate({ id: sami.id, input: { ...person('سامي'), phone: '01012345678' } });
  expect(edited).toMatchObject({ id: sami.id, phone: '01012345678' });

  const archive = new MutationObserver(qc, archivePersonMutationOptions(qc));
  await archive.mutate(sami.id);
  const after = await qc.fetchQuery({ ...personsListQueryOptions, staleTime: 0 });
  expect(after.map((p) => p.name).sort()).toEqual(['أحمد', 'محمد'].sort());
  // Archived records still resolve by id (FR-021).
  const detail = await qc.fetchQuery({ ...personDetailQueryOptions(sami.id), staleTime: 0 });
  expect(detail.archivedAt).not.toBeNull();

  expect((await local.outbox()).map((o) => o.kind)).toEqual([
    'create', 'create', 'create', 'update', 'archive',
  ]);
});

test('occasions: newest date first, undated last; search; update; archive — all offline', async () => {
  const qc = newClient();
  const save = new MutationObserver(qc, saveOccasionMutationOptions(qc));
  const base = { type: 'wedding' as const, notes: null };
  await save.mutate({ input: { ...base, title: 'Old', date: '2025-01-01' } });
  const undated = await save.mutate({ input: { ...base, title: 'Undated', date: null } });
  await save.mutate({ input: { ...base, title: 'New', date: '2026-06-01' } });

  const list = await qc.fetchQuery(occasionsListQueryOptions);
  expect(list.map((o) => o.title)).toEqual(['New', 'Old', 'Undated']);
  expect(filterOccasions(list, 'und').map((o) => o.title)).toEqual(['Undated']);

  await save.mutate({ id: undated.id, input: { ...base, title: 'Undated', date: '2026-12-01' } });
  const reordered = await qc.fetchQuery({ ...occasionsListQueryOptions, staleTime: 0 });
  expect(reordered.map((o) => o.title)).toEqual(['Undated', 'New', 'Old']);

  await new MutationObserver(qc, archiveOccasionMutationOptions(qc)).mutate(undated.id);
  const after = await qc.fetchQuery({ ...occasionsListQueryOptions, staleTime: 0 });
  expect(after.map((o) => o.title)).toEqual(['New', 'Old']);
  expect(
    (await qc.fetchQuery({ ...occasionDetailQueryOptions(undated.id), staleTime: 0 })).archivedAt,
  ).not.toBeNull();
});
