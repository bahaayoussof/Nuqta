// Reading the encrypted backups that trial builds made (owner, 2026-12-20: backups are no longer
// encrypted). For a while, release/1.0.1 trial builds encrypted each Drive backup with AES-256-GCM
// under a key kept only in that phone's Keystore (expo-secure-store), so a new phone, cleared app
// data or Delete account could never restore it — which defeats the point of a backup. Backups
// are now uploaded as plain SQLite files, as 1.0.0 always did; Google's own protection of the
// account is what guards them (the privacy policy says so). No released version encrypted.
//
// What stays here is read-only: a trial phone that still holds its key can restore its old
// encrypted backup, and any other device gets `key_missing` with a clear message. No key is
// ever created again, and the next backup replaces the encrypted copies on Drive.
import * as SecureStore from 'expo-secure-store';
import { gcm } from '@noble/ciphers/aes';
import { hexToBytes } from '@noble/ciphers/utils';

import { BackupError } from './errors';

const BACKUP_KEY = 'nuqta.backupKey';
const VERSION = 1;
const NONCE_BYTES = 12; // [version 1 byte][12-byte nonce][ciphertext + 16-byte tag]
const KEY_BYTES = 32;

async function getBackupKey(): Promise<Uint8Array | null> {
  const stored = await SecureStore.getItemAsync(BACKUP_KEY).catch(() => null);
  if (!stored) return null;
  try {
    const key = hexToBytes(stored);
    return key.length === KEY_BYTES ? key : null;
  } catch {
    return null;
  }
}

/** Removes the backup key (Delete account): encrypted backups made here can no longer be restored anywhere. */
export async function deleteBackupKey(): Promise<void> {
  await SecureStore.deleteItemAsync(BACKUP_KEY).catch(() => undefined);
}

/** True for a payload a trial build encrypted (a plaintext SQLite file starts with "SQLite format 3"). */
export function isEncryptedBackup(bytes: Uint8Array): boolean {
  return bytes.length > 1 + NONCE_BYTES && bytes[0] === VERSION;
}

/**
 * Decrypts a downloaded backup. Plaintext (pre-encryption) backups pass through unchanged. A
 * missing key means the backup was made on another device (or after Delete account): `key_missing`.
 * A payload that fails authentication is damaged: `corrupt`.
 */
export async function decryptBackup(bytes: Uint8Array): Promise<Uint8Array> {
  if (!isEncryptedBackup(bytes)) return bytes;
  const key = await getBackupKey();
  if (!key) throw new BackupError('key_missing');
  try {
    return gcm(key, bytes.slice(1, 1 + NONCE_BYTES)).decrypt(bytes.slice(1 + NONCE_BYTES));
  } catch (e) {
    throw new BackupError('corrupt', e);
  }
}
