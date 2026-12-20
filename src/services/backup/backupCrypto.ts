// Backup encryption (audit M1): a Drive backup is encrypted with AES-256-GCM before upload, with
// the key kept in the Android Keystore through expo-secure-store. The local ledger itself is NOT
// encrypted (SQLCipher was evaluated and not adopted: it needs a native rebuild, changes the
// fingerprint and has no verified Expo package — a deliberate choice, owner 2026-12-20: the data
// is just written records, nothing sensitive, so backup encryption is enough).
//
// Consequence, stated plainly: an encrypted backup can be restored ONLY on the device that made
// it. The key lives in that device's Keystore; a new phone, or a factory reset, or Delete account
// loses it, and the backup becomes unreadable. Backups made before encryption (plaintext) still
// restore: `decryptBackup` passes them through unchanged.
import { getRandomBytesAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { gcm } from '@noble/ciphers/aes';
import { bytesToHex, hexToBytes } from '@noble/ciphers/utils';

import { BackupError } from './errors';

const BACKUP_KEY = 'nuqta.backupKey';
const VERSION = 1;
const NONCE_BYTES = 12;
const KEY_BYTES = 32;

async function getOrCreateBackupKey(): Promise<Uint8Array> {
  const stored = await SecureStore.getItemAsync(BACKUP_KEY).catch(() => null);
  if (stored) {
    try {
      const key = hexToBytes(stored);
      if (key.length === KEY_BYTES) return key;
    } catch {
      // A damaged stored key is replaced below; the old backups it made are already lost.
    }
  }
  const key = await getRandomBytesAsync(KEY_BYTES);
  await SecureStore.setItemAsync(BACKUP_KEY, bytesToHex(key));
  return key;
}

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

/** True for a payload this module encrypted (a plaintext SQLite file starts with "SQLite format 3"). */
export function isEncryptedBackup(bytes: Uint8Array): boolean {
  return bytes.length > 1 + NONCE_BYTES && bytes[0] === VERSION;
}

/** Encrypts a snapshot for upload: [version 1 byte][12-byte nonce][ciphertext + 16-byte tag]. */
export async function encryptBackup(bytes: Uint8Array): Promise<Uint8Array> {
  const key = await getOrCreateBackupKey();
  const nonce = await getRandomBytesAsync(NONCE_BYTES);
  const out = new Uint8Array(1 + NONCE_BYTES + bytes.length + 16);
  out[0] = VERSION;
  out.set(nonce, 1);
  out.set(gcm(key, nonce).encrypt(bytes), 1 + NONCE_BYTES);
  return out;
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
