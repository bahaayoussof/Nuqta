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
  expect(toBackupError(new TypeError('Cannot convert undefined or null to object'))).toMatchObject({
    code: 'generic',
  });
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

test('a fetch that timed out is offline', () => {
  expect(toBackupError(new TypeError('Network request timed out'))).toMatchObject({
    code: 'offline',
  });
});

/** What expo-file-system's legacy downloadAsync rejects with when OkHttp's transfer fails. */
const transferFailure = (message: string) =>
  Object.assign(new Error(message), { code: 'FileSystemLegacyModule' });

test('a failed file transfer (no connection, DNS, timeout) is offline, not generic', () => {
  for (const message of [
    'Unable to resolve host "www.googleapis.com": No address associated with hostname',
    'timeout',
    'Software caused connection abort',
  ]) {
    expect(isNetworkFailure(transferFailure(message))).toBe(true);
    expect(toBackupError(transferFailure(message))).toMatchObject({ code: 'offline' });
  }
});

test('another coded error is not a network failure', () => {
  const other = Object.assign(new Error('File not found'), {
    code: 'ERR_FILESYSTEM_FILE_NOT_FOUND',
  });
  expect(isNetworkFailure(other)).toBe(false);
  expect(toBackupError(other)).toMatchObject({ code: 'generic' });
});

/** What expo/fetch (the app's fetch) rejects with when the request never reached the server. */
const expoFetchFailure = (native: string) => new Error(`fetch failed: ${native}`);

test('an expo/fetch connection failure is offline (airplane mode, DNS, timeout, dropped)', () => {
  for (const native of [
    'java.net.UnknownHostException: Unable to resolve host "www.googleapis.com": No address associated with hostname',
    'java.net.SocketTimeoutException: timeout',
    'java.net.ConnectException: Failed to connect to www.googleapis.com/142.250.200.10:443',
    'java.net.SocketException: Software caused connection abort',
    'java.io.IOException: unexpected end of stream on https://www.googleapis.com/...',
    'javax.net.ssl.SSLHandshakeException: connection closed',
  ]) {
    expect(isNetworkFailure(expoFetchFailure(native))).toBe(true);
    expect(toBackupError(expoFetchFailure(native))).toMatchObject({ code: 'offline' });
  }
});

test('other expo/fetch failures are not a connection problem', () => {
  for (const message of [
    'fetch failed: Unknown error',
    'fetch failed: The operation was aborted.',
  ]) {
    expect(isNetworkFailure(new Error(message))).toBe(false);
    expect(toBackupError(new Error(message))).toMatchObject({ code: 'generic' });
  }
});
