// M1: backup encryption round-trips, tampering fails, plaintext passes through, and a missing
// key refuses the backup instead of silently skipping it.
import { decryptBackup, encryptBackup, isEncryptedBackup } from '@/services/backup/backupCrypto';
import { BackupError } from '@/services/backup/errors';

import { resetSecureStoreMock } from '../../mocks/secureStore';

jest.mock('expo-crypto', () => ({
  randomUUID: () => '00000000-0000-4000-8000-000000000000',
  getRandomBytesAsync: async (n: number) =>
    new Uint8Array(require('crypto').randomBytes(n)),
}));

beforeEach(() => {
  resetSecureStoreMock();
});

const PLAINTEXT = new TextEncoder().encode('SQLite format 3\0fake-db-bytes');

describe('backup encryption (M1)', () => {
  test('encrypts and decrypts to the same bytes', async () => {
    const encrypted = await encryptBackup(PLAINTEXT);
    expect(isEncryptedBackup(encrypted)).toBe(true);
    expect(encrypted[0]).toBe(1);
    expect(encrypted.length).toBe(PLAINTEXT.length + 1 + 12 + 16);
    await expect(decryptBackup(encrypted)).resolves.toEqual(PLAINTEXT);
  });

  test('two encryptions of the same bytes differ (random nonce)', async () => {
    expect(await encryptBackup(PLAINTEXT)).not.toEqual(await encryptBackup(PLAINTEXT));
  });

  test('a tampered payload fails authentication', async () => {
    const encrypted = await encryptBackup(PLAINTEXT);
    const tampered = new Uint8Array(encrypted);
    tampered[tampered.length - 1] ^= 1;
    await expect(decryptBackup(tampered)).rejects.toMatchObject({ code: 'corrupt' });
  });

  test('a plaintext backup passes through unchanged', async () => {
    expect(isEncryptedBackup(PLAINTEXT)).toBe(false);
    await expect(decryptBackup(PLAINTEXT)).resolves.toEqual(PLAINTEXT);
  });

  test('an encrypted backup without its key is refused, not silently skipped', async () => {
    const encrypted = await encryptBackup(PLAINTEXT);
    resetSecureStoreMock(); // the key is gone (another device, or Delete account)
    await expect(decryptBackup(encrypted)).rejects.toMatchObject({ code: 'key_missing' });
    await expect(decryptBackup(encrypted)).rejects.toBeInstanceOf(BackupError);
  });
});
