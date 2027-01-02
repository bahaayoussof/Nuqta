// "Delete account" on this phone: the notebook, its working copies and the app's saved state go,
// so the next start is a first run (the start screen). The language and appearance stay: they set
// how the phone shows the app, not what the user wrote in it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

import { deleteWaitingReports } from '@/services/diagnostics/waitingReports';
import { brokenStoreFiles, deleteDbFiles, NEXT_SUFFIX } from '@/services/db/dbFiles';
import { legacyStoreFiles } from '@/services/db/legacyStore';
import { eraseNotifications } from '@/services/notifications/bookings';
import { closeLocalStore, STORE_FILE } from '@/services/db/localStore';
import { SHARE_DIR } from '@/services/sheetExport/shareDir';

import { eraseSecureState, resetDeviceIdCache } from './deviceState';
import { DOWNLOAD_FILE } from './driveClient';
import { INCOMING, SNAPSHOT } from './storeFiles';

/** Kept: `LANGUAGE_KEY` (features/settings/language) and `APPEARANCE_KEY` (…/appearance). */
export const KEPT_KEYS = ['nuqta.language', 'nuqta.appearance'];

/**
 * Closes the store and deletes its files, the backup working copies and an old build's notebooks
 * (they would be copied in again at the next start), then every saved key but `KEPT_KEYS`: the
 * backup state, the start screen's mark, the tours and this install's random id. The Keystore
 * state (the install id, the sensitive backup half) goes too, and so do the notifications Android
 * holds: the booked reminders, what is on screen and the daily check. Delete account removes the
 * Drive backups themselves first.
 */
export async function eraseDevice(): Promise<void> {
  await closeLocalStore(async () => {
    await eraseNotifications();
    // DOWNLOAD_FILE: a restore stopped between Drive's download and staging leaves a plain copy of
    // the backup behind (review Dec 23, item 7).
    const files = [
      STORE_FILE,
      STORE_FILE + NEXT_SUFFIX,
      SNAPSHOT,
      INCOMING,
      DOWNLOAD_FILE,
      ...legacyStoreFiles(),
      ...brokenStoreFiles(),
    ];
    for (const file of files) await deleteDbFiles(file);
    await deleteCacheCopies();
    await eraseSecureState();
    await deleteWaitingReports();
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((key) => !KEPT_KEYS.includes(key)));
    resetDeviceIdCache();
  });
}

/**
 * What the user's own files left in the app's cache. The photos picked for a support message: the
 * image picker copies each one there and never deletes it. The copy of an exported sheet made for
 * sharing: it goes when its sheet closes, but stays if the app is stopped before that (spec 016,
 * finding 6). Best effort: the cache is the phone's to clear too.
 */
async function deleteCacheCopies(): Promise<void> {
  const cache = FileSystem.cacheDirectory;
  if (!cache) return;
  for (const dir of ['ImagePicker', SHARE_DIR]) {
    try {
      await FileSystem.deleteAsync(`${cache}${dir}`, { idempotent: true });
    } catch {
      // Nothing to tell the user: the account is erased either way.
    }
  }
}
