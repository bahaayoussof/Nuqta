// toBackupError: only a real network failure is 'offline' — a programming TypeError is
// 'generic', so a bug in the backup code never hides behind the "no internet" banner.
import { BackupError, isNetworkFailure, toBackupError } from '@/services/backup/errors';

test('a fetch network failure is offline', () => {
  expect(toBackupError(new TypeError('Network request failed'))).toMatchObject({
    code: 'offline',
  });
});

test('a programming TypeError is generic, not offline', () => {
  expect(
    toBackupError(new TypeError("Cannot read properties of undefined (reading 'id')")),
  ).toMatchObject({ code: 'generic' });
});

test('a fetch that throws a non-network TypeError is generic', () => {
  expect(
    toBackupError(new TypeError('Cannot convert undefined or null to object')),
  ).toMatchObject({ code: 'generic' });
});

test('a BackupError passes through unchanged', () => {
  const error = new BackupError('drive_full');
  expect(toBackupError(error)).toBe(error);
});

test('isNetworkFailure only matches the network message', () => {
  expect(isNetworkFailure(new TypeError('Network request failed'))).toBe(true);
  expect(isNetworkFailure(new TypeError('Cannot read properties of undefined'))).toBe(false);
  expect(isNetworkFailure(new Error('Network request failed'))).toBe(false);
});
