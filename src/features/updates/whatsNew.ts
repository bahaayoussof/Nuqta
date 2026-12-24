import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { CHANGELOG, type Changelog, type ChangelogItem } from '@/content/changelog';
import { reportError } from '@/services/diagnostics/sentry';

import { installedVersion, isNewer, parseVersion } from './apkUpdate';

/**
 * "What's new", once after an update. The version last seen is kept on the device:
 * - A new install passes the start screen, which saves the installed version before Home opens
 *   (`useMarkStarted`), so there is nothing to show.
 * - No saved version once the start screen is behind us means an app that was in use before this
 *   existed (1.0.1 or older never saved one): every version in the changelog is new to it.
 * Delete account clears the key with the rest of the device state; the start screen saves it again.
 */
export const LAST_SEEN_KEY = 'nuqta.lastSeenVersion';

export interface Release {
  version: string;
  items: readonly ChangelogItem[];
}

export interface WhatsNew {
  /** The installed version, beside the sheet's title. */
  version: string;
  releases: Release[];
  open: boolean;
}

/**
 * The changelog's versions newer than `lastSeen` (null: all of them), newest first. None is newer
 * than the installed APK: an update over the air can bring a later version's block to an older APK.
 */
export function newReleases(
  changelog: Changelog,
  lastSeen: string | null,
  installed: string,
): Release[] {
  return Object.entries(changelog)
    .filter(
      ([version, items]) =>
        items.length > 0 &&
        parseVersion(version) !== null &&
        !isNewer(version, installed) &&
        (lastSeen === null || isNewer(version, lastSeen)),
    )
    .map(([version, items]) => ({ version, items }))
    .sort((a, b) => (isNewer(a.version, b.version) ? -1 : 1));
}

/**
 * The installed APK's version. In development `EXPO_PUBLIC_WHATS_NEW_VERSION` stands in for it, to
 * see the sheet before the version is bumped; a release build never reads it.
 */
function currentVersion(): string | null {
  const version = (__DEV__ && process.env.EXPO_PUBLIC_WHATS_NEW_VERSION) || installedVersion();
  return version && parseVersion(version) ? version : null;
}

/** Remembers the installed version as seen. Best effort: at worst the sheet shows once more. */
export async function saveSeenVersion(): Promise<void> {
  const version = currentVersion();
  if (!version) return;
  try {
    await AsyncStorage.setItem(LAST_SEEN_KEY, version);
  } catch (error) {
    reportError('whats-new', error);
  }
}

/** What to show on this open, or null. With nothing to show the installed version is saved. */
export async function loadWhatsNew(): Promise<WhatsNew | null> {
  const version = currentVersion();
  if (!version) return null;
  let stored: string | null;
  try {
    stored = await AsyncStorage.getItem(LAST_SEEN_KEY);
  } catch (error) {
    reportError('whats-new', error);
    return null;
  }
  const lastSeen = stored && parseVersion(stored) ? stored : null;
  const releases = newReleases(CHANGELOG, lastSeen, version);
  if (releases.length > 0) return { version, releases, open: true };
  if (lastSeen !== version) await saveSeenVersion();
  return null;
}

const whatsNewKey = ['whatsNew'] as const;

/** Read once per app start, and only behind the start screen. */
export function useWhatsNew() {
  return useQuery({
    queryKey: whatsNewKey,
    queryFn: loadWhatsNew,
    networkMode: 'always',
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/** Closes the sheet, any way it is closed, and remembers the version. The content stays to slide out. */
export function useCloseWhatsNew() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.setQueryData<WhatsNew | null>(whatsNewKey, (data) =>
      data ? { ...data, open: false } : data,
    );
    void saveSeenVersion();
  }, [queryClient]);
}
