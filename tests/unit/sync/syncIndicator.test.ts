import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

import { colorsLight } from '@/design-system/tokens';
import { SYNCED_FLASH_MS, SyncStatusIndicator } from '@/features/sync/SyncStatusIndicator';
import * as useDeletionCheckModule from '@/features/sync/useDeletionCheck';
import * as useSyncStatusModule from '@/features/sync/useSyncStatus';
import {
  computeSyncPercent,
  countedSyncKey,
  indicatorAction,
  INITIAL_ANNOUNCEMENT_TRACKER,
  INITIAL_SYNC_PROGRESS,
  nextSyncAnnouncement,
  nextSyncProgress,
  syncIndicator,
  syncProgressKey,
  syncRunningKey,
  syncStatusKey,
} from '@/features/sync/useSyncStatus';
import { syncEngineOptions } from '@/features/sync/useSyncEngine';
import { formatNumber } from '@/lib/money';
import type { AccountStore, StoreStatus } from '@/services/local/accountStore';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const status = (s: Partial<StoreStatus>): StoreStatus => {
  const base = { pending: 0, inFlight: 0, blocked: 0, paused: null, lastError: null, ...s };
  return { ...base, unsynchronized: base.pending + base.inFlight + base.blocked };
};

/** 010: synced is no longer hidden — it renders the synced row, with nothing to press. */
const expectSyncedRow = (tree: TestRenderer.ReactTestRenderer) => {
  expect(
    tree.root.findAllByType(Text).some((n) => n.props.children === 'كل تعديلاتك متزامنة'),
  ).toBe(true);
  expect(tree.root.findAll((n) => n.props?.accessibilityRole === 'button')).toHaveLength(0);
};

test('tap actions; deletion states never offer sign-in', () => {
  expect(indicatorAction('offline_pending')).toBe('foreground');
  expect(indicatorAction('waiting')).toBe('foreground');
  expect(indicatorAction('attention')).toBe('issues');
  expect(indicatorAction('sign_in_required')).toBe('signIn');
  expect(indicatorAction('deletion_pending')).toBe('retryDeletion');
  expect(indicatorAction('account_deleted')).toBe('keepOrRemove');
  expect(indicatorAction('syncing')).toBeNull();
});

test('RB-1b: tapping sign-in-required opens the keep/remove help with Sign in (source + copy)', () => {
  // No component renderer (ADR-020): the tap action is checked above; the dialog it opens here.
  const { readFileSync } = jest.requireActual<typeof import('node:fs')>('node:fs');
  const src = readFileSync(
    `${__dirname}/../../../src/features/sync/SyncStatusIndicator.tsx`,
    'utf8',
  );
  const signInDialog = src.slice(src.indexOf("visible={dialog === 'signIn'}"));
  expect(signInDialog).toMatch(/description=\{t\('status\.signInRequiredHelp'\)\}/);
  expect(signInDialog).toMatch(/confirmLabel=\{t\('status\.signIn'\)\}/);
  expect(src).toMatch(/action\s*\?\s*\(\) => setDialog\(action\)/); // 'signIn' → that dialog
  const en = jest.requireActual('@/i18n/locales/en/sync.json').status.signInRequiredHelp;
  const ar = jest.requireActual('@/i18n/locales/ar/sync.json').status.signInRequiredHelp;
  expect(en).toMatch(/keep using this data here/);
  expect(en).toMatch(/delete it when you sign out/);
  expect(ar).toMatch(/تكمل شغل على البيانات دي هنا/);
  expect(ar).toMatch(/حذفها وإنت بتخرج من الحساب/);
});

test('nothing queued → synced (hidden)', () => {
  expect(syncIndicator(status({}))).toEqual({ state: 'synced', n: 0 });
});

test('pending after a network/timeout failure → offline_pending', () => {
  expect(syncIndicator(status({ pending: 2, lastError: 'network' }))).toEqual({
    state: 'offline_pending',
    n: 2,
  });
  expect(syncIndicator(status({ pending: 1, lastError: 'timeout' })).state).toBe('offline_pending');
});

test('pending after a server failure → waiting; not tried yet (e.g. offline from start) → offline_pending', () => {
  expect(syncIndicator(status({ pending: 1, lastError: 'server_error' })).state).toBe('waiting');
  expect(syncIndicator(status({ pending: 3 }))).toEqual({ state: 'offline_pending', n: 3 });
});

test('in flight → syncing; blocked outranks it', () => {
  expect(syncIndicator(status({ pending: 1, inFlight: 1 }))).toEqual({ state: 'syncing', n: 2 });
  expect(syncIndicator(status({ inFlight: 1, blocked: 3 }))).toEqual({ state: 'attention', n: 3 });
});

test('sync pause outranks everything and keeps the unsynchronized count', () => {
  const busy = { pending: 1, inFlight: 1, blocked: 1 };
  expect(syncIndicator(status({ ...busy, paused: 'auth_required' }))).toEqual({
    state: 'sign_in_required',
    n: 3,
  });
  expect(syncIndicator(status({ ...busy, paused: 'deletion_pending' })).state).toBe(
    'deletion_pending',
  );
  expect(syncIndicator(status({ paused: 'account_deleted' }))).toEqual({
    state: 'account_deleted',
    n: 0,
  });
});

describe('three-state sync indicator and progress calculation', () => {
  test('three states: hidden when nothing pending/running, pending when idle or 0%, syncing when > 0%', () => {
    expect(syncIndicator(status({}), { isRunning: false, total: 0 })).toEqual({
      state: 'synced',
      n: 0,
    });
    // Pull-only run with nothing in the outbox stays hidden.
    expect(syncIndicator(status({}), { isRunning: true, total: 0 })).toEqual({
      state: 'synced',
      n: 0,
    });
    // Pending changes and not syncing.
    expect(syncIndicator(status({ pending: 3 }), { isRunning: false })).toEqual({
      state: 'offline_pending',
      n: 3,
    });
    // Never show 0%: if run starts with nothing completed yet (or nothing sendable), keep pending banner.
    expect(syncIndicator(status({ pending: 3 }), { isRunning: true, total: 3 })).toEqual({
      state: 'offline_pending',
      n: 3,
    });
    // Syncing stays in syncing state even between ops when inFlight is 0 once percent > 0.
    expect(
      syncIndicator(status({ pending: 3, inFlight: 0 }), { isRunning: true, total: 4 }),
    ).toEqual({
      state: 'syncing',
      n: 3,
      percent: 25,
    });
  });

  test('percentage calculation tracks total pending, recomputes mid-run, and caps at 99%', () => {
    let progress = INITIAL_SYNC_PROGRESS;
    // Start with 4 pending ops -> 0% (hidden behind pending banner until > 0%).
    progress = nextSyncProgress(progress, 4, true);
    expect(progress).toEqual({ active: true, total: 4, prevRemaining: 4 });
    expect(computeSyncPercent(progress.total, 4)).toBe(0);

    // 1 op confirmed -> 3 left -> 25%.
    progress = nextSyncProgress(progress, 3, true);
    expect(progress).toEqual({ active: true, total: 4, prevRemaining: 3 });
    expect(computeSyncPercent(progress.total, 3)).toBe(25);

    // 2 more ops added mid-run -> remaining jumps from 3 to 5 -> total becomes 6, completed = 1 -> 17%.
    progress = nextSyncProgress(progress, 5, true);
    expect(progress).toEqual({ active: true, total: 6, prevRemaining: 5 });
    expect(computeSyncPercent(progress.total, 5)).toBe(17);

    // 2 more confirmed -> 3 left -> 50%.
    progress = nextSyncProgress(progress, 3, true);
    expect(computeSyncPercent(progress.total, 3)).toBe(50);

    // All confirmed (pull still running) -> capped at 99% until run finishes.
    progress = nextSyncProgress(progress, 0, true);
    expect(computeSyncPercent(progress.total, 0)).toBe(99);
    expect(
      syncIndicator(status({ pending: 0 }), { isRunning: true, total: progress.total }),
    ).toEqual({
      state: 'syncing',
      n: 0,
      percent: 99,
    });

    // Run ends -> resets and hides.
    progress = nextSyncProgress(progress, 0, false);
    expect(progress).toEqual(INITIAL_SYNC_PROGRESS);
    expect(computeSyncPercent(0, 0)).toBe(0);
    expect(syncIndicator(status({ pending: 0 }), { isRunning: false, total: 0 })).toEqual({
      state: 'synced',
      n: 0,
    });
  });

  test('transition from syncing back to pending when run stops with items left (never flashes done)', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const fakeStore = { userId: 'u1' } as AccountStore;
    const opts = syncEngineOptions(qc, fakeStore);

    const observed: ReturnType<typeof syncIndicator>[] = [];
    const record = () => {
      const st = qc.getQueryData<StoreStatus>(syncStatusKey('u1'));
      const running = qc.getQueryData<boolean>(syncRunningKey('u1')) ?? false;
      const prog = qc.getQueryData<typeof INITIAL_SYNC_PROGRESS>(syncProgressKey('u1'));
      if (!st) return;
      observed.push(
        syncIndicator(st, {
          isRunning: running,
          total: running && prog?.active ? prog.total : undefined,
        }),
      );
    };

    // Start with 5 pending.
    opts.onStatus?.(status({ pending: 5 }));
    record();

    // Sync run starts -> 0% keeps pending banner.
    opts.onRunningChange?.(true);
    opts.onStatus?.(status({ pending: 5 }));
    record();

    // 2 items confirmed; inFlight is momentarily 0 between ops -> syncing (40%), no flicker.
    opts.onStatus?.(status({ pending: 3, inFlight: 0 }));
    record();

    // Run stops with 3 items left (e.g. network error) -> goes straight to pending (n = 3).
    opts.onRunningChange?.(false);
    record();
    opts.onStatus?.(status({ pending: 3, lastError: 'network' }));
    record();

    expect(observed).toEqual([
      { state: 'offline_pending', n: 5 },
      { state: 'offline_pending', n: 5 },
      { state: 'syncing', n: 3, percent: 40 },
      { state: 'offline_pending', n: 3 },
      { state: 'offline_pending', n: 3 },
    ]);
    expect(observed.some((s) => s.state === 'synced')).toBe(false);
  });

  test('two-form counted copy for 0, 1, 2, 3, 5, 10, 11, 15, 99, 100, 101, 103, 111, and 2005', async () => {
    const i18nextMod = jest.requireActual<
      typeof import('i18next') & { default?: typeof import('i18next') }
    >('i18next');
    const i18next = i18nextMod.default ?? i18nextMod;
    const arSync = jest.requireActual('@/i18n/locales/ar/sync.json');
    const enSync = jest.requireActual('@/i18n/locales/en/sync.json');

    const arI18n = i18next.createInstance();
    await arI18n.init({
      lng: 'ar',
      ns: ['sync'],
      defaultNS: 'sync',
      resources: { ar: { sync: arSync } },
      interpolation: { escapeValue: false },
    });

    const enI18n = i18next.createInstance();
    await enI18n.init({
      lng: 'en',
      ns: ['sync'],
      defaultNS: 'sync',
      resources: { en: { sync: enSync } },
      interpolation: { escapeValue: false },
    });

    // At count 0, pending never reaches the banner; indicator stays hidden.
    expect(syncIndicator(status({ pending: 0 }), { isRunning: false, total: 0 })).toEqual({
      state: 'synced',
      n: 0,
    });
    expect(syncIndicator(status({ pending: 0 }), { isRunning: true, total: 0 })).toEqual({
      state: 'synced',
      n: 0,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(SyncStatusIndicator),
        ),
      );
    });
    // 010 (owner 2026-12-09): already synced on open → no row.
    expect(tree.toJSON()).toBeNull();
    await act(async () => {
      tree.unmount();
    });

    const counts = [0, 1, 2, 3, 5, 10, 11, 15, 99, 100, 101, 103, 111, 2005];
    const arOut = counts.map((c) =>
      c === 0
        ? null
        : arI18n.t(countedSyncKey('status.pending', c, 'ar'), { n: formatNumber(c, 'ar') }),
    );
    const enOut = counts.map((c) =>
      c === 0
        ? null
        : enI18n.t(countedSyncKey('status.pending', c, 'en'), { n: formatNumber(c, 'en') }),
    );

    expect(arOut).toEqual([
      null,
      'لسه في 1 تغيير محتاج مزامنة',
      'لسه في 2 تغيير محتاج مزامنة',
      'لسه في 3 تغييرات محتاجة تتزامن',
      'لسه في 5 تغييرات محتاجة تتزامن',
      'لسه في 10 تغييرات محتاجة تتزامن',
      'لسه في 11 تغيير محتاج مزامنة',
      'لسه في 15 تغيير محتاج مزامنة',
      'لسه في 99 تغيير محتاج مزامنة',
      'لسه في 100 تغيير محتاج مزامنة',
      'لسه في 101 تغيير محتاج مزامنة',
      'لسه في 103 تغيير محتاج مزامنة',
      'لسه في 111 تغيير محتاج مزامنة',
      'لسه في 2,005 تغيير محتاج مزامنة',
    ]);
    expect(enOut).toEqual([
      null,
      '1 change still to sync',
      '2 changes still to sync',
      '3 changes still to sync',
      '5 changes still to sync',
      '10 changes still to sync',
      '11 changes still to sync',
      '15 changes still to sync',
      '99 changes still to sync',
      '100 changes still to sync',
      '101 changes still to sync',
      '103 changes still to sync',
      '111 changes still to sync',
      '2,005 changes still to sync',
    ]);

    expect(arSync.status.syncing).toBe('جارٍ المزامنة {{percent}}%');
    expect(enSync.status.syncing).toBe('Syncing {{percent}}%');
    expect(formatNumber(42, 'ar')).toBe('42');
    expect(formatNumber(1234, 'en')).toBe('1,234');
  });

  test('screen reader: announces only on state changes and 25/50/75/100 milestones, never on every step', () => {
    let tracker = INITIAL_ANNOUNCEMENT_TRACKER;
    const announcements: string[] = [];
    const step = (ind: ReturnType<typeof syncIndicator>, text: string | null) => {
      const res = nextSyncAnnouncement(tracker, ind, 'ar', text);
      tracker = res.next;
      if (res.announcement) announcements.push(res.announcement);
    };

    // Initial synced -> nothing.
    step({ state: 'synced', n: 0 }, null);
    // State change to pending -> announces once, re-render does not repeat.
    step({ state: 'offline_pending', n: 100 }, 'لسه في 100 تغيير محتاج مزامنة');
    step({ state: 'offline_pending', n: 100 }, 'لسه في 100 تغيير محتاج مزامنة');
    // State change pending -> syncing (at 3%) -> announces syncing started.
    step({ state: 'syncing', n: 97, percent: 3 }, 'جارٍ المزامنة 3%');
    // Intermediate steps 4%..24% -> NO announcements.
    for (let p = 4; p <= 24; p++) {
      step({ state: 'syncing', n: 100 - p, percent: p }, `جارٍ المزامنة ${p}%`);
    }
    // 25% milestone -> announces once; duplicate 25% and 26%..49% -> silent.
    step({ state: 'syncing', n: 75, percent: 25 }, 'جارٍ المزامنة 25%');
    step({ state: 'syncing', n: 75, percent: 25 }, 'جارٍ المزامنة 25%');
    for (let p = 26; p <= 49; p++) {
      step({ state: 'syncing', n: 100 - p, percent: p }, `جارٍ المزامنة ${p}%`);
    }
    // 50% milestone, then 51%..74% silent, then 75% milestone, then 76%..99% silent.
    step({ state: 'syncing', n: 50, percent: 50 }, 'جارٍ المزامنة 50%');
    for (let p = 51; p <= 74; p++) {
      step({ state: 'syncing', n: 100 - p, percent: p }, `جارٍ المزامنة ${p}%`);
    }
    step({ state: 'syncing', n: 25, percent: 75 }, 'جارٍ المزامنة 75%');
    for (let p = 76; p <= 99; p++) {
      step({ state: 'syncing', n: 100 - p, percent: p }, `جارٍ المزامنة ${p}%`);
    }
    // State change syncing -> synced -> announces 100% completion.
    step({ state: 'synced', n: 0 }, null);

    expect(announcements).toEqual([
      'لسه في 100 تغيير محتاج مزامنة',
      'جارٍ المزامنة',
      'جارٍ المزامنة 25%',
      'جارٍ المزامنة 50%',
      'جارٍ المزامنة 75%',
      'تمت المزامنة 100%',
    ]);
  });

  test('SyncStatusIndicator uses static accessibilityLabel (no percent), no liveRegion, and announces milestones only', async () => {
    const announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});

    let currentIndicator: ReturnType<typeof syncIndicator> = {
      state: 'syncing',
      n: 97,
      percent: 3,
    };
    const hookSpy = jest
      .spyOn(useSyncStatusModule, 'useSyncStatus')
      .mockImplementation(() => currentIndicator);

    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const render = () =>
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(SyncStatusIndicator),
      );

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(render());
    });

    // Visual text shows 3%, progress bar is present, but accessibilityLabel is static (no %) and no liveRegion.
    const barNode = tree.root.find((n) => typeof n.props?.accessibilityLabel === 'string');
    expect(barNode.props.accessibilityLabel).toBe('جارٍ المزامنة');
    expect(barNode.props.accessibilityLabel).not.toMatch(/\d|%/);
    expect(barNode.props.accessibilityLiveRegion).toBeUndefined();
    expect(tree.root.findAllByType(Text).some((t) => String(t.props.children).includes('3%'))).toBe(
      true,
    );
    expect(tree.root.findByProps({ testID: 'sync-progress-bar' })).toBeTruthy();

    // Update to 4% and 5%: no new announcement.
    const countAfterStart = announceSpy.mock.calls.length;
    await act(async () => {
      currentIndicator = { state: 'syncing', n: 96, percent: 4 };
      tree.update(render());
    });
    await act(async () => {
      currentIndicator = { state: 'syncing', n: 95, percent: 5 };
      tree.update(render());
    });
    expect(announceSpy).toHaveBeenCalledTimes(countAfterStart);

    // Reach 25%: announces once.
    await act(async () => {
      currentIndicator = { state: 'syncing', n: 75, percent: 25 };
      tree.update(render());
    });
    expect(announceSpy).toHaveBeenCalledTimes(countAfterStart + 1);
    expect(announceSpy.mock.calls.at(-1)?.[0]).toMatch(/25%/);

    // Finish run -> synced: announces 100% completion.
    await act(async () => {
      currentIndicator = { state: 'synced', n: 0 };
      tree.update(render());
    });
    expect(announceSpy).toHaveBeenCalledTimes(countAfterStart + 2);
    expect(announceSpy.mock.calls.at(-1)?.[0]).toMatch(/100%/);
    expectSyncedRow(tree);

    await act(async () => {
      tree.unmount();
    });
    hookSpy.mockRestore();
    announceSpy.mockRestore();
  });
});

// 010 T009 (research R11, SC-009): the sync row on Settings — every state renders, icons, warning
// colour, chevron only with an action, and each tap does what the old strip did.
describe('010 sync row: rendered states and taps', () => {
  type Node = TestRenderer.ReactTestInstance;
  let qc: QueryClient;
  let hookSpy: jest.SpyInstance;

  const ICON: Record<useSyncStatusModule.SyncIndicatorState, string> = {
    synced: 'broken/CloudCheckIcon',
    offline_pending: 'broken/CloudOffIcon',
    waiting: 'broken/ClockCircleIcon',
    syncing: 'broken/RefreshIcon',
    attention: 'broken/DangerTriangleIcon',
    sign_in_required: 'broken/Login2Icon',
    deletion_pending: 'broken/ClockCircleIcon',
    account_deleted: 'broken/CloudOffIcon',
  };
  const STATES = Object.keys(ICON) as useSyncStatusModule.SyncIndicatorState[];
  const isChevron = (n: Node) =>
    String(n.type) === 'broken/AltArrowLeftIcon' || String(n.type) === 'broken/AltArrowRightIcon';
  const rowPressable = (tree: TestRenderer.ReactTestRenderer) =>
    tree.root.findAll(
      (n) => n.props?.accessibilityRole === 'button' && typeof n.props.onPress === 'function',
    );
  const dialogWith = (tree: TestRenderer.ReactTestRenderer, description: string) =>
    tree.root.find((n) => n.props?.description === description && 'visible' in n.props);

  beforeEach(() => {
    qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    mockPush.mockClear();
  });

  afterEach(() => {
    hookSpy?.mockRestore();
    qc.clear();
  });

  const renderWith = async (
    indicator: useSyncStatusModule.SyncIndicator,
    wrap: (el: React.ReactElement) => React.ReactElement = (el) => el,
  ) => {
    hookSpy = jest.spyOn(useSyncStatusModule, 'useSyncStatus').mockReturnValue(indicator);
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          wrap(React.createElement(SyncStatusIndicator)),
        ),
      );
    });
    return tree;
  };

  /** Re-render the same tree with a new hook value (the sync state changing while Settings is open). */
  const switchTo = async (
    tree: TestRenderer.ReactTestRenderer,
    indicator: useSyncStatusModule.SyncIndicator,
    wrap: (el: React.ReactElement) => React.ReactElement = (el) => el,
  ) => {
    hookSpy.mockReturnValue(indicator);
    await act(async () => {
      tree.update(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          wrap(React.createElement(SyncStatusIndicator)),
        ),
      );
    });
  };
  const advance = (ms: number) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });
  const syncedTexts = (tree: TestRenderer.ReactTestRenderer) =>
    tree.root
      .findAllByType(Text)
      .filter(
        (n) =>
          n.props.children === 'كل تعديلاتك متزامنة' || n.props.children === 'All changes synced',
      );

  describe('synced confirmation (owner 2026-12-09: short, then gone)', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('(a0) opening Settings already synced → no row', async () => {
      const tree = await renderWith({ state: 'synced', n: 0 });
      expect(syncedTexts(tree)).toHaveLength(0);
      expect(tree.root.findAll((n) => String(n.type) === 'broken/CloudCheckIcon')).toHaveLength(0);
      await act(async () => tree.unmount());
    });

    test('(a) sync finishes → synced row (AR, cloud-check, no chevron, role text) for SYNCED_FLASH_MS, then gone', async () => {
      expect(SYNCED_FLASH_MS).toBe(2000);
      const tree = await renderWith({ state: 'syncing', n: 3, percent: 60 });
      await switchTo(tree, { state: 'synced', n: 0 });
      expectSyncedRow(tree);
      expect(tree.root.findAll((n) => String(n.type) === 'broken/CloudCheckIcon')).toHaveLength(1);
      expect(tree.root.findAll(isChevron)).toHaveLength(0);
      expect(
        tree.root.findAll((n) => n.props?.accessibilityRole === 'text').length,
      ).toBeGreaterThan(0);

      await advance(SYNCED_FLASH_MS - 1);
      expect(syncedTexts(tree)).toHaveLength(1);
      await advance(1);
      expect(syncedTexts(tree)).toHaveLength(0);
      expect(tree.root.findAll((n) => String(n.type) === 'broken/CloudCheckIcon')).toHaveLength(0);
      await act(async () => tree.unmount());
    });

    test('(a-en) English synced text during the confirmation', async () => {
      const i18nextMod = jest.requireActual<
        typeof import('i18next') & { default?: typeof import('i18next') }
      >('i18next');
      const i18next = i18nextMod.default ?? i18nextMod;
      const { I18nextProvider } =
        jest.requireActual<typeof import('react-i18next')>('react-i18next');
      const en = i18next.createInstance();
      await en.init({
        lng: 'en',
        ns: ['sync'],
        defaultNS: 'sync',
        resources: { en: { sync: jest.requireActual('@/i18n/locales/en/sync.json') } },
        interpolation: { escapeValue: false },
      });
      const wrap = (el: React.ReactElement) =>
        React.createElement(I18nextProvider, { i18n: en }, el);
      const tree = await renderWith({ state: 'syncing', n: 3, percent: 60 }, wrap);
      await switchTo(tree, { state: 'synced', n: 0 }, wrap);
      expect(
        tree.root.findAllByType(Text).some((n) => n.props.children === 'All changes synced'),
      ).toBe(true);
      await advance(SYNCED_FLASH_MS);
      expect(syncedTexts(tree)).toHaveLength(0);
      await act(async () => tree.unmount());
    });

    test.each(['offline_pending', 'waiting'] as const)(
      '(b) %s: n = 0 on open → no row; count drains to 0 → short synced row, then gone',
      async (state) => {
        const idle = await renderWith({ state, n: 0 });
        expect(syncedTexts(idle)).toHaveLength(0);
        await act(async () => idle.unmount());

        const tree = await renderWith({ state, n: 2 });
        await switchTo(tree, { state, n: 0 });
        expectSyncedRow(tree);
        await advance(SYNCED_FLASH_MS);
        expect(syncedTexts(tree)).toHaveLength(0);
        await act(async () => tree.unmount());
      },
    );

    test('(b2) a new sync during the confirmation replaces it; finishing again restarts it', async () => {
      const tree = await renderWith({ state: 'syncing', n: 3, percent: 60 });
      await switchTo(tree, { state: 'synced', n: 0 });
      await advance(1500);
      await switchTo(tree, { state: 'syncing', n: 1, percent: 50 });
      expect(syncedTexts(tree)).toHaveLength(0);
      expect(tree.root.findByProps({ testID: 'sync-progress-bar' })).toBeTruthy();
      await switchTo(tree, { state: 'synced', n: 0 });
      await advance(1500);
      expect(syncedTexts(tree)).toHaveLength(1);
      await advance(500);
      expect(syncedTexts(tree)).toHaveLength(0);
      await act(async () => tree.unmount());
    });

    test.each([
      'offline_pending',
      'syncing',
      'attention',
      'sign_in_required',
      'deletion_pending',
      'account_deleted',
    ] as const)('(b3) %s stays shown while it lasts', async (state) => {
      const tree = await renderWith({ state, n: 2, percent: state === 'syncing' ? 40 : undefined });
      await advance(SYNCED_FLASH_MS * 5);
      expect(tree.root.findAll((n) => n.type === ICON[state])).toHaveLength(1);
      await act(async () => tree.unmount());
    });
  });

  test.each(STATES.filter((s) => s !== 'synced'))(
    '(c)(d)(e) %s: icon, warning colour, chevron only with an action',
    async (state) => {
      const tree = await renderWith({ state, n: 2, percent: state === 'syncing' ? 40 : undefined });
      const [stateIcon] = tree.root.findAll((n) => n.type === ICON[state]);
      expect(stateIcon).toBeDefined();
      expect(stateIcon.props.color).toBe(
        state === 'attention' ? colorsLight.warning : colorsLight.textSecondary,
      );
      const hasAction = useSyncStatusModule.indicatorAction(state) !== null;
      expect(tree.root.findAll(isChevron)).toHaveLength(hasAction ? 1 : 0);
      expect(rowPressable(tree).length > 0).toBe(hasAction);
      await act(async () => tree.unmount());
    },
  );

  test('(f) attention → Needs Attention screen', async () => {
    const tree = await renderWith({ state: 'attention', n: 2 });
    await act(async () => rowPressable(tree)[0].props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/sync-issues');
    await act(async () => tree.unmount());
  });

  test('(f) offline_pending → foreground-only notice', async () => {
    const tree = await renderWith({ state: 'offline_pending', n: 2 });
    const info = jest.requireActual('@/i18n/locales/ar/sync.json').status.foregroundOnlyInfo;
    expect(dialogWith(tree, info).props.visible).toBe(false);
    await act(async () => rowPressable(tree)[0].props.onPress());
    expect(dialogWith(tree, info).props.visible).toBe(true);
    await act(async () => tree.unmount());
  });

  test('offline_pending: says the edits are saved on this device, with no count', async () => {
    const tree = await renderWith({ state: 'offline_pending', n: 3 });
    const saved = jest.requireActual('@/i18n/locales/ar/sync.json').status.offlinePending;
    expect(saved).not.toMatch(/\d|{{/);
    expect(tree.root.findAllByType(Text).some((n) => n.props.children === saved)).toBe(true);
    await act(async () => tree.unmount());
  });

  test('(f) sign_in_required → sign-in help dialog', async () => {
    const tree = await renderWith({ state: 'sign_in_required', n: 2 });
    const help = jest.requireActual('@/i18n/locales/ar/sync.json').status.signInRequiredHelp;
    expect(dialogWith(tree, help).props.visible).toBe(false);
    await act(async () => rowPressable(tree)[0].props.onPress());
    expect(dialogWith(tree, help).props.visible).toBe(true);
    await act(async () => tree.unmount());
  });

  test('(f) deletion_pending → deletion status check', async () => {
    const check = jest.spyOn(useDeletionCheckModule, 'checkDeletion').mockResolvedValue(null);
    const tree = await renderWith({ state: 'deletion_pending', n: 2 });
    await act(async () => rowPressable(tree)[0].props.onPress());
    expect(check).toHaveBeenCalledTimes(1);
    await act(async () => tree.unmount());
    check.mockRestore();
  });

  test('(f) account_deleted → keep/remove notice', async () => {
    const set = jest.spyOn(useDeletionCheckModule.useDeletionNotices.getState(), 'set');
    const tree = await renderWith({ state: 'account_deleted', n: 2 });
    await act(async () => rowPressable(tree)[0].props.onPress());
    expect(set).toHaveBeenCalledWith({ confirmed: true });
    await act(async () => tree.unmount());
    set.mockRestore();
    useDeletionCheckModule.useDeletionNotices.setState({ confirmed: false });
  });

  test.each(['syncing', 'synced'] as const)('(f) %s → nothing to press', async (state) => {
    const tree = await renderWith({ state, n: 0, percent: state === 'syncing' ? 40 : undefined });
    expect(rowPressable(tree)).toHaveLength(0);
    await act(async () => tree.unmount());
  });

  test('(g) attention two-form copy for 1, 2, 3, 10, 11 (AR + EN)', () => {
    const ar = jest.requireActual('@/i18n/locales/ar/sync.json').status;
    const en = jest.requireActual('@/i18n/locales/en/sync.json').status;
    const pick = (table: Record<string, string>, lang: 'ar' | 'en', c: number) =>
      table[countedSyncKey('status.attention', c, lang).slice('status.'.length)].replace(
        '{{n}}',
        String(c),
      );
    expect([1, 2, 3, 10, 11].map((c) => pick(ar, 'ar', c))).toEqual([
      'في 1 تعديل محتاج مراجعتك',
      'في 2 تعديل محتاج مراجعتك',
      'في 3 تعديلات محتاجة مراجعتك',
      'في 10 تعديلات محتاجة مراجعتك',
      'في 11 تعديل محتاج مراجعتك',
    ]);
    expect([1, 2, 3, 10, 11].map((c) => pick(en, 'en', c))).toEqual([
      '1 change needs your review',
      '2 changes need your review',
      '3 changes need your review',
      '10 changes need your review',
      '11 changes need your review',
    ]);
  });
});
