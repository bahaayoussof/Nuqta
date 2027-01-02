// Nuqta Dev (com.nuqta.app.dev) as a release build: no APK update (that is the real app) and no
// crash reports.
import * as Sentry from '@sentry/react-native';
import { Platform } from 'react-native';

import { apkUpdatesEnabled } from '@/features/updates/apkUpdate';
import { initSentry } from '@/services/diagnostics/sentry';

let mockPackage: string | undefined;
jest.mock('../../../modules/app-updater', () => ({
  get NuqtaAppUpdater() {
    return {
      installerPackageName: () => null,
      ...(mockPackage === undefined ? {} : { packageName: () => mockPackage }),
    };
  },
}));

const dev = (globalThis as { __DEV__: boolean }).__DEV__;
const realOS = Platform.OS;
const setOS = (os: string) =>
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

beforeAll(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = false;
  setOS('android');
});
afterAll(() => {
  (globalThis as { __DEV__: boolean }).__DEV__ = dev;
  setOS(realOS);
});

test.each([
  ['com.nuqta.app', true],
  ['com.nuqta.app.dev', false],
  // APKs up to 1.1.0 have no packageName().
  [undefined, true],
])('package %s: updates and crash reports %s', (name, on) => {
  mockPackage = name;
  const init = jest.spyOn(Sentry, 'init').mockImplementation(() => undefined);
  expect(initSentry()).toBe(on);
  expect(apkUpdatesEnabled()).toBe(on);
  // Not started at all: `enabled: false` leaves the SDK's Android side running (spec 018, finding 3).
  expect(init).toHaveBeenCalledTimes(on ? 1 : 0);
  init.mockRestore();
});
