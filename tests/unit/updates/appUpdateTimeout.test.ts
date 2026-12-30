// The OTA check and download have a time limit (audit, Dec 28): expo-updates sets none on the whole
// call, and Settings' row could spin for good.
import * as Updates from 'expo-updates';

import {
  CHECK_TIMEOUT_MS,
  FETCH_TIMEOUT_MS,
  updateInBackground,
  useAppUpdate,
} from '@/features/updates/appUpdate';

jest.mock('expo-updates', () => ({
  __esModule: true,
  isEnabled: true,
  manifest: {},
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
}));
// On Wi-Fi an update downloads by itself, so no size is asked first.
jest.mock('../../../modules/app-updater', () => ({
  NuqtaAppUpdater: { isUnmeteredNetwork: () => true },
}));

const check = jest.mocked(Updates.checkForUpdateAsync);
const fetchUpdate = jest.mocked(Updates.fetchUpdateAsync);
const found = { isAvailable: true, manifest: {} } as Updates.UpdateCheckResult;
const brought = { isNew: true, manifest: {} } as Updates.UpdateFetchResult;
const nothing = { isNew: false } as Updates.UpdateFetchResult;

const start = useAppUpdate.getState();
const dev = __DEV__;

beforeEach(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  jest.useFakeTimers();
  check.mockReset();
  fetchUpdate.mockReset();
  useAppUpdate.setState(start, true);
});
afterEach(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = dev;
  jest.useRealTimers();
});

test('a check with no answer ends as failed, and the next one can run', async () => {
  check.mockReturnValueOnce(new Promise(() => {}));
  const first = updateInBackground(1, true);
  await jest.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS);
  await first;
  expect(useAppUpdate.getState()).toMatchObject({ phase: 'idle', checkFailed: true });

  check.mockResolvedValue({ isAvailable: false } as Updates.UpdateCheckResult);
  await updateInBackground(2, true);
  expect(check).toHaveBeenCalledTimes(2);
  expect(useAppUpdate.getState().checkFailed).toBe(false);
});

test('a slow download inside the limit is not cut', async () => {
  check.mockResolvedValue(found);
  let arrive!: (result: Updates.UpdateFetchResult) => void;
  fetchUpdate.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
  const run = updateInBackground(1, true);
  await jest.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS - 1);
  expect(useAppUpdate.getState().phase).toBe('downloading');
  arrive(brought);
  await run;
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('past the limit it offers Try again, and still takes the download if it comes in', async () => {
  check.mockResolvedValue(found);
  let arrive!: (result: Updates.UpdateFetchResult) => void;
  fetchUpdate.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
  const run = updateInBackground(1, true);
  await jest.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS);
  await run;
  expect(useAppUpdate.getState().phase).toBe('failed');

  arrive(brought);
  await jest.advanceTimersByTimeAsync(0);
  expect(useAppUpdate.getState().phase).toBe('ready');
});

test('a retry that finds nothing newer keeps the download that came in late', async () => {
  check.mockResolvedValue(found);
  let arrive!: (result: Updates.UpdateFetchResult) => void;
  let answer!: (result: Updates.UpdateFetchResult) => void;
  fetchUpdate
    .mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)))
    .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  const first = updateInBackground(1, true);
  await jest.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS);
  await first;
  const retry = updateInBackground(2, true);
  await jest.advanceTimersByTimeAsync(0);
  arrive(brought);
  await jest.advanceTimersByTimeAsync(0);
  answer(nothing);
  await retry;
  expect(useAppUpdate.getState().phase).toBe('ready');
});
