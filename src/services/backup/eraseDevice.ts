// "Delete account" on this phone: the notebook, its working copies and the app's saved state go,
// so the next start is a first run (the start screen). The language, appearance and app lock stay:
// they set how the phone shows and guards the app, not what the user wrote in it.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { deleteDbFiles, NEXT_SUFFIX } from '@/services/local/dbFiles';
import { legacyStoreFiles } from '@/services/local/legacyStore';
import { closeLocalStore, STORE_FILE } from '@/services/local/localStore';

import { eraseSecureState, resetDeviceIdCache } from './deviceState';
import { INCOMING, SNAPSHOT } from './storeFiles';

/**
 * Kept: `LANGUAGE_KEY` (features/settings/language), `APPEARANCE_KEY` (…/appearance) and
 * `APP_LOCK_KEY` (features/appLock/appLock).
 */
export const KEPT_KEYS = ['nuqta.language', 'nuqta.appearance', 'nuqta.appLock'];

/**
 * Closes the store and deletes its files, the backup working copies and an old build's notebooks
 * (they would be copied in again at the next start), then every saved key but `KEPT_KEYS`: the
 * backup state, the start screen's mark, the tours and this install's random id. The Keystore
 * state (the install id, the sensitive backup half) goes too. Delete account removes the Drive
 * backups themselves first.
 */
export async function eraseDevice(): Promise<void> {
  await closeLocalStore();
  const files = [STORE_FILE, STORE_FILE + NEXT_SUFFIX, SNAPSHOT, INCOMING, ...legacyStoreFiles()];
  for (const file of files) await deleteDbFiles(file);
  await eraseSecureState();
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((key) => !KEPT_KEYS.includes(key)));
  resetDeviceIdCache();
}
