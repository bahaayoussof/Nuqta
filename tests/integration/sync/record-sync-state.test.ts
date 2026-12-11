// Pending badge gap (2026-11-29 device finding): a record's details must show its own sync state —
// pending (queued or in flight), blocked, synced — read from the local queue, for persons and
// occasions alike, through the same query the details screen uses.
import { MutationObserver, QueryClient, QueryObserver } from '@tanstack/react-query';

import { occasionDetailQueryOptions, saveOccasionMutationOptions } from '@/features/occasions/useOccasions';
import { personDetailQueryOptions, savePersonMutationOptions } from '@/features/persons/usePersons';
import { syncEngineOptions } from '@/features/sync/useSyncEngine';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakePersonsBackend').fakePersons.supabase,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('@/services/sync/syncEngine', () => ({ syncEngine: { trigger: jest.fn() } }));

const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });

let local: LocalHarness;
beforeEach(async () => {
  local = await openLocalHarness();
});
afterEach(() => local.close());

const serverRow = (id: string, fields: Record<string, unknown>) => ({
  id,
  ...fields,
  version: 2,
  archived_at: null,
  created_at: '2026-11-29T00:00:00Z',
  updated_at: '2026-11-29T00:00:00Z',
});

describe.each([
  {
    entity: 'person' as const,
    seed: () => local.seedPerson({ name: 'Ali' }),
    edit: { name: 'Ali', phone: null, relationship: null, notes: 'local' },
    detail: personDetailQueryOptions,
    save: savePersonMutationOptions,
  },
  {
    entity: 'occasion' as const,
    seed: () => local.seedOccasion({ title: 'Wedding' }),
    edit: { title: 'Wedding', type: 'wedding', occasionDate: null, notes: 'local' },
    detail: occasionDetailQueryOptions,
    save: saveOccasionMutationOptions,
  },
])('$entity details sync state', ({ entity, seed, edit, detail, save }) => {
  test('synced → pending (queued) → pending (in flight) → blocked → synced', async () => {
    const qc = newClient();
    const rec = await seed();
    // The details screen stays subscribed while the edit screen is on top of it.
    const screen = new QueryObserver(qc, detail(rec.id));
    const states: unknown[] = [];
    const unsubscribe = screen.subscribe((r) => states.push(r.data?.syncState));
    const shown = async () => (await qc.fetchQuery(detail(rec.id))).syncState;
    // Local reads stay cached until invalidated: a run that blocked or confirmed an op tells the
    // screens through the engine's `onChange`, as the app's engine does at the end of that run.
    const runChangedData = () => syncEngineOptions(qc, local.store).onChange?.();

    expect(await shown()).toBe('synced');

    await new MutationObserver(qc, save(qc)).mutate({ id: rec.id, input: edit as never });
    expect(await shown()).toBe('pending');
    expect(screen.getCurrentResult().data?.syncState).toBe('pending');

    const [op] = await local.store.nextOps();
    await local.store.markInFlight(op);
    expect(await shown()).toBe('pending'); // "syncing" is still not synced
    await local.store.markRetry(op, 'network', 0);
    expect(await shown()).toBe('pending');

    await local.store.markBlocked(op, 'conflict');
    runChangedData();
    expect(await shown()).toBe('blocked');

    await local.store.confirm(op, serverRow(rec.id, { ...rec, notes: 'local' }) as never);
    runChangedData();
    expect(await shown()).toBe('synced');
    unsubscribe();
    expect(states).toContain('pending');
  });

  test('the list item carries the same state', async () => {
    const rec = await seed();
    await local.store.writeChange(entity, 'update', rec.id, { notes: 'local' });
    const [item] = await local.store.list(entity);
    expect(item.sync_state).toBe('pending');
  });
});
