// Spec 022 DC-007: the mail says Android 15, the version its owner knows, not the internal 35.
import { Platform } from 'react-native';

import { phoneSystem } from '@/lib/phoneSystem';

const realOS = Platform.OS;
const realConstants = Object.getOwnPropertyDescriptor(Platform, 'constants');
const realVersion = Object.getOwnPropertyDescriptor(Platform, 'Version');
const set = (os: string, version: number, release?: string) => {
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
  Object.defineProperty(Platform, 'Version', { get: () => version, configurable: true });
  Object.defineProperty(Platform, 'constants', {
    get: () => (release === undefined ? {} : { Release: release }),
    configurable: true,
  });
};

afterEach(() => {
  Object.defineProperty(Platform, 'OS', { get: () => realOS, configurable: true });
  if (realConstants) Object.defineProperty(Platform, 'constants', realConstants);
  if (realVersion) Object.defineProperty(Platform, 'Version', realVersion);
});

test('Android: the release, not the API level', () => {
  set('android', 35, '15');
  expect(phoneSystem()).toEqual({ os: 'Android', version: '15' });
});

test('Android with no release falls back to the API level', () => {
  set('android', 35);
  expect(phoneSystem()).toEqual({ os: 'Android', version: '35' });
  set('android', 35, ' ');
  expect(phoneSystem()).toEqual({ os: 'Android', version: '35' });
});
