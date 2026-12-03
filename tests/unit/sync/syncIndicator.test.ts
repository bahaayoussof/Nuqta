import { indicatorAction, syncIndicator } from '@/features/sync/useSyncStatus';
import type { StoreStatus } from '@/services/local/accountStore';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));

const status = (s: Partial<StoreStatus>): StoreStatus => {
  const base = { pending: 0, inFlight: 0, blocked: 0, paused: null, lastError: null, ...s };
  return { ...base, unsynchronized: base.pending + base.inFlight + base.blocked };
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
  const src = readFileSync(`${__dirname}/../../../src/features/sync/SyncStatusIndicator.tsx`, 'utf8');
  const signInDialog = src.slice(src.indexOf("visible={dialog === 'signIn'}"));
  expect(signInDialog).toMatch(/description=\{t\('status\.signInRequiredHelp'\)\}/);
  expect(signInDialog).toMatch(/confirmLabel=\{t\('status\.signIn'\)\}/);
  expect(src).toMatch(/action\s*\?\s*\(\) => setDialog\(action\)/); // 'signIn' → that dialog
  const en = jest.requireActual('@/i18n/locales/en/sync.json').status.signInRequiredHelp;
  const ar = jest.requireActual('@/i18n/locales/ar/sync.json').status.signInRequiredHelp;
  expect(en).toMatch(/keep using this data here/);
  expect(en).toMatch(/remove it when you sign out/);
  expect(ar).toMatch(/متابعة استخدام هذه البيانات هنا/);
  expect(ar).toMatch(/إزالتها عند تسجيل الخروج/);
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
