// Backups are no longer encrypted (owner, 2026-12-20). What stays is reading a trial build's
// encrypted backup: it decrypts when this phone still has its key, a missing key is refused with
// key_missing (never silently skipped), tampering fails, and plaintext passes through.
import { gcm } from '@noble/ciphers/aes';
import { bytesToHex } from '@noble/ciphers/utils';
import { randomBytes } from 'node:crypto';
import * as SecureStore from 'expo-secure-store';

import { decryptBackup, deleteBackupKey, isEncryptedBackup } from '@/services/backup/backupCrypto';
import { BackupError } from '@/services/backup/errors';

import { resetSecureStoreMock } from '../../mocks/secureStore';

beforeEach(() => {
  resetSecureStoreMock();
});

const PLAINTEXT = new TextEncoder().encode('SQLite format 3\0fake-db-bytes');

/** What a trial build uploaded: [version 1][12-byte nonce][ciphertext + tag], key in SecureStore. */
async function trialEncrypted(bytes: Uint8Array): Promise<Uint8Array> {
  const key = new Uint8Array(randomBytes(32));
  await SecureStore.setItemAsync('nuqta.backupKey', bytesToHex(key));
  const nonce = new Uint8Array(randomBytes(12));
  const sealed = gcm(key, nonce).encrypt(bytes);
  const out = new Uint8Array(1 + 12 + sealed.length);
  out[0] = 1;
  out.set(nonce, 1);
  out.set(sealed, 13);
  return out;
}

test('a plaintext backup (every released build) passes through unchanged', async () => {
  expect(isEncryptedBackup(PLAINTEXT)).toBe(false);
  await expect(decryptBackup(PLAINTEXT)).resolves.toEqual(PLAINTEXT);
});

test("a trial build's encrypted backup still restores on the phone that has its key", async () => {
  const encrypted = await trialEncrypted(PLAINTEXT);
  expect(isEncryptedBackup(encrypted)).toBe(true);
  await expect(decryptBackup(encrypted)).resolves.toEqual(PLAINTEXT);
});

test('a tampered encrypted payload fails authentication', async () => {
  const encrypted = await trialEncrypted(PLAINTEXT);
  encrypted[encrypted.length - 1] ^= 1;
  await expect(decryptBackup(encrypted)).rejects.toMatchObject({ code: 'corrupt' });
});

test('an encrypted backup without its key is refused, not silently skipped', async () => {
  const encrypted = await trialEncrypted(PLAINTEXT);
  await deleteBackupKey(); // another phone, cleared data, or Delete account
  await expect(decryptBackup(encrypted)).rejects.toMatchObject({ code: 'key_missing' });
  await expect(decryptBackup(encrypted)).rejects.toBeInstanceOf(BackupError);
});
