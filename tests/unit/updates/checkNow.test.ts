// "Check for update" in Settings (1.2.0): the OTA check first, then GitHub; a check with no answer
// never reads as up to date.
import { useApkUpdate } from '@/features/updates/apkUpdate';
import * as apkUpdate from '@/features/updates/apkUpdate';
import { useAppUpdate } from '@/features/updates/appUpdate';
import * as appUpdate from '@/features/updates/appUpdate';
import { checkForUpdatesNow } from '@/features/updates/checkNow';

const otaStart = useAppUpdate.getState();
const apkStart = useApkUpdate.getState();
let ota: jest.SpyInstance;
let apk: jest.SpyInstance;

beforeEach(() => {
  jest.spyOn(appUpdate, 'updatesEnabled').mockReturnValue(true);
  jest.spyOn(apkUpdate, 'apkUpdatesEnabled').mockReturnValue(true);
  ota = jest.spyOn(appUpdate, 'updateInBackground').mockResolvedValue();
  apk = jest.spyOn(apkUpdate, 'checkApkUpdate').mockResolvedValue();
});
afterEach(() => {
  useAppUpdate.setState(otaStart, true);
  useApkUpdate.setState(apkStart, true);
  jest.restoreAllMocks();
});

test('both answer with nothing new, without waiting for the usual gaps', async () => {
  await expect(checkForUpdatesNow()).resolves.toBe(true);
  expect(ota).toHaveBeenCalledWith(expect.any(Number), true);
  expect(apk).toHaveBeenCalledWith(expect.any(Number), true);
});

test('no answer from the update server', async () => {
  useAppUpdate.setState({ checkFailed: true });
  await expect(checkForUpdatesNow()).resolves.toBe(false);
  expect(apk).not.toHaveBeenCalled();
});

test('no answer from GitHub', async () => {
  useApkUpdate.setState({ checkFailed: true });
  await expect(checkForUpdatesNow()).resolves.toBe(false);
});

test('an OTA update found: GitHub is not asked', async () => {
  useAppUpdate.setState({ phase: 'large' });
  await expect(checkForUpdatesNow()).resolves.toBe(true);
  expect(apk).not.toHaveBeenCalled();
});

test('installed from Play: the OTA answer alone', async () => {
  jest.spyOn(apkUpdate, 'apkUpdatesEnabled').mockReturnValue(false);
  await expect(checkForUpdatesNow()).resolves.toBe(true);
  expect(apk).not.toHaveBeenCalled();
});
