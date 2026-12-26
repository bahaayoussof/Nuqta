// "What's new": which versions show, and what is remembered.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { CHANGELOG, type Changelog } from '@/content/changelog';
import * as apkUpdate from '@/features/updates/apkUpdate';
import {
  LAST_SEEN_KEY,
  loadWhatsNew,
  newReleases,
  saveSeenVersion,
} from '@/features/updates/whatsNew';
import * as sentry from '@/services/diagnostics/sentry';

const item = { titleKey: 'changelog:v110.backup.title', descKey: 'changelog:v110.backup.desc' };
// Out of order on purpose; 1.0.10 sorts after 1.0.9 as a version, before it as text.
const changelog: Changelog = {
  '1.0.9': [item],
  '1.0.10': [item],
  '1.0.2': [item],
  '1.1.0': [item],
  '1.0.4': [],
  next: [item],
};
const versions = (lastSeen: string | null, installed: string) =>
  newReleases(changelog, lastSeen, installed).map((r) => r.version);

let installed: jest.SpyInstance;
beforeEach(async () => {
  await AsyncStorage.clear();
  installed = jest.spyOn(apkUpdate, 'installedVersion').mockReturnValue('1.1.0');
});
afterEach(() => {
  jest.restoreAllMocks();
  delete process.env.EXPO_PUBLIC_WHATS_NEW_VERSION;
});

describe('newReleases', () => {
  test('one update: only its own version', () => {
    expect(versions('1.0.9', '1.0.10')).toEqual(['1.0.10']);
  });
  test('several versions at once: all of them, newest first, compared as numbers', () => {
    expect(versions('1.0.2', '1.1.0')).toEqual(['1.1.0', '1.0.10', '1.0.9']);
  });
  test('an app that never saved a version sees everything up to the installed one', () => {
    expect(versions(null, '1.0.9')).toEqual(['1.0.9', '1.0.2']);
  });
  test('a version above the installed APK waits (an OTA can bring its block early)', () => {
    expect(versions('1.0.2', '1.0.8')).toEqual([]);
    expect(versions(null, '1.0.1')).toEqual([]);
  });
  test('the same version, and one already seen: nothing', () => {
    expect(versions('1.1.0', '1.1.0')).toEqual([]);
    expect(versions('1.1.0', '1.0.9')).toEqual([]);
  });
});

describe('loadWhatsNew', () => {
  const seen = () => AsyncStorage.getItem(LAST_SEEN_KEY);

  test('from 1.0.1, which saved nothing: 1.1.0 shows, and is not seen until it is closed', async () => {
    expect(await loadWhatsNew()).toEqual({
      version: '1.1.0',
      releases: [{ version: '1.1.0', items: CHANGELOG['1.1.0'] }],
      open: true,
    });
    expect(await seen()).toBeNull();
    // The app was killed with the sheet open: it shows again.
    expect(await loadWhatsNew()).not.toBeNull();
  });

  test('after the version is saved: nothing', async () => {
    await saveSeenVersion();
    expect(await seen()).toBe('1.1.0');
    expect(await loadWhatsNew()).toBeNull();
  });

  test('an update with no block is remembered without a sheet', async () => {
    await saveSeenVersion();
    installed.mockReturnValue('1.1.1');
    expect(await loadWhatsNew()).toBeNull();
    expect(await seen()).toBe('1.1.1');
  });

  test('an unreadable saved version counts as none', async () => {
    await AsyncStorage.setItem(LAST_SEEN_KEY, 'x');
    expect(await loadWhatsNew()).not.toBeNull();
  });

  test('no installed version, or a storage error: no sheet, and nothing is written', async () => {
    installed.mockReturnValue(null);
    expect(await loadWhatsNew()).toBeNull();
    installed.mockReturnValue('1.1.0');
    const report = jest.spyOn(sentry, 'reportError').mockImplementation(() => undefined);
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('disk'));
    expect(await loadWhatsNew()).toBeNull();
    expect(report).toHaveBeenCalledWith('whats-new', expect.any(Error));
    expect(await seen()).toBeNull();
  });

  test('in development a stand-in version shows the sheet before the bump', async () => {
    installed.mockReturnValue('1.0.1');
    expect(await loadWhatsNew()).toBeNull();
    process.env.EXPO_PUBLIC_WHATS_NEW_VERSION = '1.1.0';
    expect((await loadWhatsNew())?.version).toBe('1.1.0');
  });
});

test('every changelog version is three numbers and has items', () => {
  for (const [version, items] of Object.entries(CHANGELOG)) {
    expect(apkUpdate.parseVersion(version)).not.toBeNull();
    expect(items.length).toBeGreaterThan(0);
  }
});
