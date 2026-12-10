// Needs Attention never fails silently: every action error maps to a message (one test per bucket),
// a failed discard plan shows inline under its card, and a failed list read shows an error state
// with retry instead of "nothing needs review".
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import SyncIssuesScreen from '@/app/(app)/sync-issues';
import { Button } from '@/design-system/Button';
import {
  CascadeFailedError,
  NeedsConnectionError,
  RecordMissingError,
  type SyncIssueAction,
  syncIssueErrorKey,
} from '@/features/sync/useSyncIssues';
import i18n from '@/i18n';
import { DiscardChangedError } from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';
import { syncEngine } from '@/services/sync/syncEngine';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const locked = Object.assign(new Error('Call to function rejected'), {
  cause: new Error('database is locked'),
});

describe('syncIssueErrorKey buckets', () => {
  test('no error → no message', () => {
    expect(syncIssueErrorKey(null, 'discard')).toBeNull();
    expect(syncIssueErrorKey(undefined)).toBeNull();
  });

  test.each([
    [new RecordMissingError(), 'sync:errors.recordMissing'],
    [new NeedsConnectionError(), 'sync:errors.needsConnection'],
    [new DiscardChangedError('plan'), 'sync:cascade.changed'],
    [new CascadeFailedError(locked), 'sync:cascade.failed'],
  ])('mapped class %p keeps its own message', (error, key) => {
    for (const action of ['retry', 'discard', 'keepMine', 'useSaved'] as const)
      expect(syncIssueErrorKey(error, action)).toBe(key);
  });

  test('storage full → the existing storageFull text, for every action', () => {
    const full = new LocalStoreError('storage_full');
    for (const action of ['retry', 'discard', 'keepMine', 'useSaved'] as const)
      expect(syncIssueErrorKey(full, action)).toBe('transactions:errors.storageFull');
  });

  test('unmapped error on Discard → cascade.failed', () => {
    expect(syncIssueErrorKey(locked, 'discard')).toBe('sync:cascade.failed');
    expect(syncIssueErrorKey(new LocalStoreError('io'), 'discard')).toBe('sync:cascade.failed');
  });

  test.each(['retry', 'keepMine', 'useSaved', undefined] as (SyncIssueAction | undefined)[])(
    'unmapped error on %s → errors.actionFailed',
    (action) => {
      expect(syncIssueErrorKey(locked, action)).toBe('sync:errors.actionFailed');
      expect(syncIssueErrorKey(new TypeError('x'), action)).toBe('sync:errors.actionFailed');
    },
  );

  test('every key exists in ar and en', async () => {
    // Only the active language's copy is loaded at start; load both to check both.
    await i18n.loadLanguages(['ar', 'en']);
    const keys = [
      'sync:errors.actionFailed',
      'sync:issues.loadFailed',
      'sync:cascade.failed',
      'transactions:errors.storageFull',
    ];
    for (const lng of ['ar', 'en'])
      for (const key of keys) expect(i18n.exists(key, { lng })).toBe(true);
  });
});

describe('Needs Attention screen', () => {
  const X = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  let local: LocalHarness;
  let tree: ReactTestRenderer | undefined;
  const t = i18n.getFixedT('ar', 'sync');

  beforeEach(async () => {
    local = await openLocalHarness();
    jest.spyOn(syncEngine, 'trigger').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    if (tree) await act(async () => tree?.unmount());
    tree = undefined;
    jest.restoreAllMocks();
    local.close();
  });

  async function render() {
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
    await act(async () => {
      tree = create(
        <QueryClientProvider client={qc}>
          <SyncIssuesScreen />
        </QueryClientProvider>,
      );
    });
    return tree!;
  }

  async function waitFor(check: () => boolean) {
    for (let i = 0; i < 300 && !check(); i++) {
      await act(() => new Promise((r) => setTimeout(r, 10)));
    }
    expect(check()).toBe(true);
  }

  const texts = (r: ReactTestRenderer) =>
    r.root.findAll((n) => n.type === Text).map((n) => String(n.props.children));
  const button = (r: ReactTestRenderer, label: string) =>
    r.root.findAll((n) => n.type === Button && n.props.label === label);

  /** X never confirmed, its create blocked → card with Edit + Discard. */
  async function blockedPerson() {
    await local.store.writeChange('person', 'create', X, {
      name: 'X',
      phone: null,
      relationship: null,
      notes: null,
    });
    const [head] = await local.store.ops(X);
    await local.store.markInFlight(head!);
    await local.store.markBlocked(head!, 'validation');
  }

  test('a failed list read shows the error state with retry, never "nothing needs review"', async () => {
    await blockedPerson();
    const blockedOps = jest
      .spyOn(local.store, 'blockedOps')
      .mockRejectedValueOnce(new Error('store read failed'));

    const screen = await render();
    await waitFor(() => texts(screen).includes(t('issues.loadFailed')));
    expect(texts(screen)).not.toContain(t('issues.empty'));
    const retry = button(screen, t('issues.retry'));
    expect(retry).toHaveLength(1);

    // Retry reads the list again (it works now): the card replaces the error.
    await act(async () => retry[0].props.onPress());
    await waitFor(() => texts(screen).includes('X'));
    expect(blockedOps).toHaveBeenCalledTimes(2);
    expect(texts(screen)).not.toContain(t('issues.loadFailed'));
  });

  test('a failed discard plan shows cascade.failed under the card; the card stays usable', async () => {
    await blockedPerson();
    jest.spyOn(local.store, 'discardPlan').mockRejectedValueOnce(locked);

    const screen = await render();
    await waitFor(() => texts(screen).includes('X'));
    await act(async () => button(screen, t('issues.discard'))[0].props.onPress());
    await waitFor(() => texts(screen).includes(t('cascade.failed')));
    expect(button(screen, t('issues.discard'))[0].props.disabled).toBe(false);

    // Tapping again works: the plan is read and the dialog opens (the error clears).
    await act(async () => button(screen, t('issues.discard'))[0].props.onPress());
    await waitFor(() => !texts(screen).includes(t('cascade.failed')));
    expect(texts(screen)).toContain(t('discard.title'));
  });
});
