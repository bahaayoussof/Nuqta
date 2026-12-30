// The device's backup state when Android's Keystore fails (audit Dec 24, #8): a failed read is not
// "nothing stored", so it never signs the phone out of Drive, and two writes at once keep both.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';

import { backupHealth } from '@/services/backup/backupHealth';
import {
  EMPTY_BACKUP_STATE,
  getDeviceId,
  readBackupState,
  resetDeviceIdCache,
  writeBackupState,
} from '@/services/backup/deviceState';

import { resetSecureStoreMock, secureStoreMock } from '../../mocks/secureStore';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const EMAIL = 'me@example.com';
const broken = async () => {
  throw new Error('Keystore operation failed');
};
const readWorks = secureStoreMock.getItemAsync.getMockImplementation()!;
const writeWorks = secureStoreMock.setItemAsync.getMockImplementation()!;
const keystore = {
  failReads: () => secureStoreMock.getItemAsync.mockImplementation(broken),
  failWrites: () => secureStoreMock.setItemAsync.mockImplementation(broken),
  works: () => {
    secureStoreMock.getItemAsync.mockImplementation(readWorks);
    secureStoreMock.setItemAsync.mockImplementation(writeWorks);
  },
};
/** The app was stopped and started again: nothing is left in memory. */
const restart = () => resetDeviceIdCache();

const signIn = () =>
  writeBackupState({
    ...EMPTY_BACKUP_STATE,
    linkedEmail: EMAIL,
    lastSyncedFileId: 'f1',
    driveFolderId: 'folder',
    lastSuccessAt: 1000,
  });

beforeEach(async () => {
  keystore.works();
  await AsyncStorage.clear();
  resetSecureStoreMock();
  resetDeviceIdCache();
  (Sentry.captureException as jest.Mock).mockClear();
});
afterAll(() => keystore.works());

test('one failed read is tried again, and nothing changes', async () => {
  await signIn();
  restart();
  secureStoreMock.getItemAsync.mockImplementationOnce(broken);
  expect(await readBackupState()).toMatchObject({ linkedEmail: EMAIL, linkLost: false });
});

test('reads that fail later in a run answer from the copy read before', async () => {
  await signIn();
  keystore.failReads();
  expect(await readBackupState()).toMatchObject({ linkedEmail: EMAIL, linkLost: false });
  await writeBackupState({ lastError: 'offline' });
  keystore.works();
  restart();
  expect(await readBackupState()).toMatchObject({ linkedEmail: EMAIL, lastError: 'offline' });
});

test('with nothing to answer from, the state says "sign in again", and a write keeps the account', async () => {
  await signIn();
  restart();
  keystore.failReads();
  const state = await readBackupState();
  expect(state).toMatchObject({ linkedEmail: null, linkLost: true });
  expect(backupHealth(state)).toEqual({ kind: 'needs_sign_in' });
  await writeBackupState({ lastError: 'generic', driveFolderId: 'other' });
  expect((await readBackupState()).linkLost).toBe(true);

  // The Keystore works again at the next start: the phone was never signed out.
  keystore.works();
  restart();
  expect(await readBackupState()).toMatchObject({
    linkedEmail: EMAIL,
    lastSyncedFileId: 'f1',
    driveFolderId: 'folder',
    lastError: 'generic',
    linkLost: false,
  });
});

test('a phone updated from a build without the mark is known by its last backup', async () => {
  await AsyncStorage.setItem('nuqta.backup', JSON.stringify({ lastSuccessAt: 1000 }));
  keystore.failReads();
  expect((await readBackupState()).linkLost).toBe(true);
});

test('the failure is reported once per run', async () => {
  await signIn();
  restart();
  keystore.failReads();
  await readBackupState();
  await readBackupState();
  expect(Sentry.captureException).toHaveBeenCalledTimes(1);
});

test('a Keystore that lost the account says "sign in again"; signing in or out ends it', async () => {
  await signIn();
  await secureStoreMock.deleteItemAsync('nuqta.secureState');
  restart();
  expect((await readBackupState()).linkLost).toBe(true);
  await writeBackupState({ lastMergeSkipped: null }); // any other write keeps saying it
  expect((await readBackupState()).linkLost).toBe(true);
  await signIn();
  expect(await readBackupState()).toMatchObject({ linkedEmail: EMAIL, linkLost: false });
  await writeBackupState(EMPTY_BACKUP_STATE);
  restart();
  expect(await readBackupState()).toMatchObject({ linkedEmail: null, linkLost: false });
});

test('a phone that was never linked is not asked to sign in, even when the read fails', async () => {
  await writeBackupState({ driveFolderDuplicate: false });
  restart();
  keystore.failReads();
  const state = await readBackupState();
  expect(state.linkLost).toBe(false);
  expect(backupHealth(state)).toEqual({ kind: 'unlinked' });
});

test('a write the Keystore refused wins over its older copy, and moves over later', async () => {
  await signIn();
  keystore.failWrites();
  await writeBackupState({ lastSyncedFileId: 'f2' });
  expect((await readBackupState()).lastSyncedFileId).toBe('f2');
  keystore.works();
  expect((await readBackupState()).lastSyncedFileId).toBe('f2');
  expect(await AsyncStorage.getItem('nuqta.backup')).not.toContain(EMAIL);
  restart();
  expect(await readBackupState()).toMatchObject({ linkedEmail: EMAIL, lastSyncedFileId: 'f2' });
});

test('two writes at once keep both changes', async () => {
  await signIn();
  await Promise.all([
    writeBackupState({ driveFolderId: 'folder-2' }),
    writeBackupState({ lastError: 'offline' }),
    writeBackupState({ warningsShown: 2 }),
  ]);
  expect(await readBackupState()).toMatchObject({
    driveFolderId: 'folder-2',
    lastError: 'offline',
    warningsShown: 2,
    linkedEmail: EMAIL,
  });
});

test('a Keystore that cannot be written is reported once, and the account is kept', async () => {
  jest.mocked(Sentry.captureException).mockClear();
  keystore.failWrites();
  await writeBackupState({ linkedEmail: EMAIL });
  await writeBackupState({ linkedName: 'Me' });
  expect(Sentry.captureException).toHaveBeenCalledTimes(1);
  expect((await readBackupState()).linkedEmail).toBe(EMAIL);
  keystore.works();
});

test('a failed read answers with the same id, and never replaces it', async () => {
  const id = await getDeviceId();
  restart();
  keystore.failReads();
  expect(await getDeviceId()).toBe(id);
  keystore.works();
  restart();
  expect(await getDeviceId()).toBe(id);
});

test('an id made before there was a copy gets one, and survives a failed read', async () => {
  const id = await getDeviceId();
  await AsyncStorage.removeItem('nuqta.deviceId'); // as an earlier build left it
  restart();
  expect(await getDeviceId()).toBe(id);
  restart();
  keystore.failReads();
  expect(await getDeviceId()).toBe(id);
});

test('a failed read with no copy: one stand-in, and the Keystore id once it reads again', async () => {
  const id = await getDeviceId();
  await AsyncStorage.removeItem('nuqta.deviceId');
  restart();
  keystore.failReads();
  const standIn = await getDeviceId();
  expect(standIn).not.toBe(id);
  restart();
  expect(await getDeviceId()).toBe(standIn); // not a new id at every start
  keystore.works();
  restart();
  expect(await getDeviceId()).toBe(id);
});
