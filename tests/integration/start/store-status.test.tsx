// Audit Dec 24, #13: when the notebook does not open, the screen says why and offers the ways out,
// and the developer hears about it.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { Linking, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import { StoreStatusView } from '@/features/startup/StoreStatusView';
import { openStoreGate, type StoreGateState } from '@/features/startup/useStoreGate';
import i18n from '@/i18n';
import * as backupService from '@/services/backup/backupService';
import type { DriveBackup } from '@/services/backup/driveClient';
import { LocalStoreError } from '@/services/db/db';
import * as dbFiles from '@/services/db/dbFiles';
import * as localStore from '@/services/db/localStore';
import * as sentry from '@/services/diagnostics/sentry';
import * as support from '@/services/support/supportSender';

jest.mock('expo-splash-screen', () => ({ hide: jest.fn(), preventAutoHideAsync: jest.fn() }));

const found: DriveBackup = {
  id: 'f1',
  name: 'x',
  md5: null,
  schema: 1,
  deviceId: 'other',
  createdAt: Date.UTC(2026, 11, 10, 9),
  appVersion: '1.0.0',
  persons: 4,
  occasions: 2,
  transactions: 9,
  deleted: 0,
};

let tree: ReactTestRenderer | undefined;
let client: QueryClient;
const onRetry = jest.fn();
const label = (key: string) => i18n.t(`backup:${key}`);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
  jest.spyOn(sentry, 'reportError').mockImplementation(() => undefined);
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
  client.clear();
  jest.restoreAllMocks();
  onRetry.mockClear();
});

const show = (state: Exclude<StoreGateState, 'ready'>) =>
  act(async () => {
    tree = create(
      <QueryClientProvider client={client}>
        <StoreStatusView state={state} onRetry={onRetry} />
      </QueryClientProvider>,
    );
  });
const texts = () => tree!.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const buttons = () => tree!.root.findAllByType(Button).map((b) => b.props.label as string);
const press = async (name: string) => {
  await act(async () =>
    tree!.root
      .findAllByType(Button)
      .find((b) => b.props.label === name)!
      .props.onPress(),
  );
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
};

// The splash is held while the store opens, so a message about it has to take it down.
test('the splash stays while the store opens and goes for a message', async () => {
  const hide = jest.mocked(SplashScreen.hide);
  hide.mockClear();
  await show('opening');
  expect(hide).not.toHaveBeenCalled();
  await act(async () => tree!.unmount());
  await show('failed');
  expect(hide).toHaveBeenCalled();
});

test.each([
  ['opening', []],
  ['unreadable', ['store.retry', 'store.restore', 'store.saveCopy', 'store.contact']],
  ['failed', ['store.retry', 'store.restore', 'store.saveCopy', 'store.contact']],
  ['upgrade_failed', ['store.retry', 'store.restore', 'store.saveCopy', 'store.contact']],
  ['legacy_import_failed', ['store.retry', 'store.contact']],
  ['storage_full', ['store.retry', 'store.contact']],
  ['update_required', ['store.download', 'store.saveCopy', 'store.contact']],
] as const)('%s offers %j', async (state, keys) => {
  await show(state);
  expect(buttons()).toEqual(keys.map(label));
});

test('restore shows the backup first and replaces nothing until it is confirmed', async () => {
  jest.spyOn(backupService, 'linkForRestore').mockResolvedValue(found);
  const restore = jest.spyOn(backupService, 'restoreLatest').mockResolvedValue({} as never);
  await show('unreadable');
  await press(label('store.restore'));
  expect(texts().some((s) => s.includes('4 أشخاص') && s.includes('9 معاملات'))).toBe(true);
  expect(restore).not.toHaveBeenCalled();
  await press(label('start.confirm'));
  expect(restore).toHaveBeenCalledTimes(1);
});

test('with no backup on Drive it says so', async () => {
  jest.spyOn(backupService, 'linkForRestore').mockResolvedValue(null);
  await show('unreadable');
  await press(label('store.restore'));
  expect(texts()).toContain(label('errors.notFound'));
  expect(buttons()).toContain(label('store.restore'));
});

test('save a copy: says when it is saved, says when it failed, and nothing when cancelled', async () => {
  const save = jest.spyOn(dbFiles, 'exportStoreFiles');
  await show('failed');
  save.mockResolvedValueOnce(false);
  await press(label('store.saveCopy'));
  expect(texts()).not.toContain(label('store.copySaved'));
  save.mockResolvedValueOnce(true);
  await press(label('store.saveCopy'));
  expect(texts()).toContain(label('store.copySaved'));
  save.mockRejectedValueOnce(new Error('io'));
  await press(label('store.saveCopy'));
  expect(texts()).toContain(label('store.copyFailed'));
});

test('contact opens a mail with the state, and an old app opens the download page', async () => {
  const send = jest.spyOn(support, 'sendSupportMessage').mockResolvedValue('opened');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await show('update_required');
  await press(label('store.contact'));
  expect(send.mock.calls[0][0].body).toContain('update_required');
  await press(label('store.download'));
  expect(open).toHaveBeenCalledWith('https://github.com/bahaayoussof/Nuqta/releases/latest');
});

test.each([
  ['unreadable', true],
  ['upgrade_failed', true],
  ['io', true],
  ['storage_full', false],
  ['newer_schema', false],
] as const)('a store that fails with %s is reported: %s', async (category, reported) => {
  const error = new LocalStoreError(category);
  jest.spyOn(localStore, 'openLocalStore').mockRejectedValue(error);
  await expect(openStoreGate()).rejects.toBe(error);
  expect(jest.mocked(sentry.reportError).mock.calls).toEqual(
    reported ? [['store-gate', error]] : [],
  );
});
