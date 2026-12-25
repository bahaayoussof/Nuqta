// Drive backup trial, Backup screen: the actions sit at the bottom and show only when they apply.
// "Save a copy" while this device has unsaved data, "Restore" when Drive holds a backup with data
// that this device does not already have, and
// "Sign out" whenever Google is linked.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import BackupScreen from '@/app/(app)/backup';
import { setBackupDeps } from '@/services/backup/backupService';
import { writeBackupState } from '@/services/backup/deviceState';
import { BackupError } from '@/services/backup/errors';
import type { DriveBackup } from '@/services/backup/driveClient';
import i18n from '@/i18n';
import { Icon } from '@/components/Icon';
import { BACKUP_NOTE_COLORS } from '@/features/backup/BackupNoteLine';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';
import { resetSecureStoreMock } from '../../mocks/secureStore';

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));
let mockBottomInset = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: mockBottomInset, left: 0, right: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  // Backup encryption (M1) draws its key and nonce from here.
  getRandomBytesAsync: async (n: number) =>
    new Uint8Array(jest.requireActual('node:crypto').randomBytes(n)),
}));

const backup: DriveBackup = {
  id: 'f1',
  name: 'x',
  md5: null,
  schema: 1,
  deviceId: 'other',
  createdAt: Date.UTC(2026, 11, 10, 9),
  appVersion: '1.0.0',
  persons: 1,
  occasions: 0,
  transactions: 0,
  deleted: 0,
};

let onDrive: DriveBackup[];
/** What Drive answers instead of a list. */
let driveError: 'offline' | 'permission' | null;
let downloadImpl: (...args: unknown[]) => Promise<unknown> = async () => undefined;
let harness: LocalHarness;
let qc: QueryClient;
let tree: ReactTestRenderer | null = null;

beforeEach(async () => {
  await AsyncStorage.clear();
  // Device state and the backup key live in SecureStore now (L7, M1): clear them too.
  resetSecureStoreMock();
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  onDrive = [];
  driveError = null;
  downloadImpl = async () => undefined;
  harness = await openLocalHarness();
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  setBackupDeps({
    auth: {
      link: jest.fn(async () => ({
        email: 'me@example.com',
        name: 'Zaki',
        photo: null,
        driveGranted: true,
      })),
      profile: jest.fn(async () => {
        throw new Error('offline');
      }),
      accessToken: jest.fn(),
      invalidate: jest.fn(),
      unlink: jest.fn(),
    },
    drive: {
      list: async () => {
        if (driveError) throw new BackupError(driveError);
        return onDrive;
      },
      upload: jest.fn(),
      download: jest.fn((...args: unknown[]) => downloadImpl(...args)),
      remove: jest.fn(),
      exists: async (id: string) => {
        if (driveError) throw new BackupError(driveError);
        return onDrive.some((b) => b.id === id);
      },
      removeFolder: jest.fn(),
    },
    now: () => Date.UTC(2026, 11, 12),
    appVersion: '1.0.0',
  });
});

afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = null;
  qc.clear();
  setBackupDeps(null);
  harness.close();
});

const texts = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));
const label = (key: string) => i18n.t(`backup:screen.${key}`);

async function render() {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <BackupScreen />
      </QueryClientProvider>,
    );
  });
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

const nameButton = () =>
  tree!.root.find(
    (n) => n.props?.testID === 'account-name' && typeof n.props.onPress === 'function',
  );
/** The hero's backup line: its text and the icon beside it. */
const statusLine = () => {
  const [line] = tree!.root.findAll((n) => n.props?.testID === 'account-backup-status');
  if (!line) return null;
  const icon = line.findByType(Icon).props;
  return { text: String(line.findByType(Text).props.children), icon: icon.name, color: icon.color };
};

const linked = () => writeBackupState({ linkedEmail: 'me@example.com' });

test('not linked: the name to write, no email or backup line, and only the Google button', async () => {
  await render();
  expect(texts()).toContain(label('link'));
  expect(texts()).toContain(label('nameEmpty'));
  expect(texts().filter((s) => s.includes('@'))).toEqual([]);
  expect(statusLine()).toBeNull();
  for (const key of ['backupNow', 'restore', 'unlink']) expect(texts()).not.toContain(label(key));
});

test('linked, empty notebook, nothing on Drive: only Sign out', async () => {
  await linked();
  await render();
  expect(texts()).toContain(label('unlink'));
  expect(texts()).not.toContain(label('backupNow'));
  expect(texts()).not.toContain(label('restore'));
});

test('unsaved data shows Save a copy; a backup on Drive shows Restore', async () => {
  await linked();
  await harness.seedPerson({ name: 'Amal' });
  onDrive = [backup];
  await render();
  const all = texts();
  expect(all).toContain(label('backupNow'));
  expect(all).toContain(label('restore'));
  // The order at the bottom: save, restore, sign out.
  expect(all.indexOf(label('backupNow'))).toBeLessThan(all.indexOf(label('restore')));
  expect(all.indexOf(label('restore'))).toBeLessThan(all.indexOf(label('unlink')));
});

test('an empty backup on Drive (linked before any data) hides Restore', async () => {
  await linked();
  onDrive = [{ ...backup, deviceId: 'this', persons: 0 }];
  await render();
  expect(texts()).not.toContain(label('restore'));
  expect(texts()).toContain(label('unlink'));
});

test('the copy this device already saved hides Restore', async () => {
  await writeBackupState({ linkedEmail: 'me@example.com', lastSyncedFileId: backup.id });
  onDrive = [backup];
  await render();
  expect(texts()).not.toContain(label('restore'));
});

test('data that is already on Drive hides Save a copy', async () => {
  await harness.seedPerson({ name: 'Amal' });
  await writeBackupState({
    linkedEmail: 'me@example.com',
    lastStamp: await harness.store.changeStamp(),
    lastSuccessAt: Date.UTC(2026, 11, 12),
  });
  await render();
  expect(texts()).not.toContain(label('backupNow'));
  expect(texts()).toContain(label('unlink'));
});

// Phone test, Dec 24: after the backups were deleted elsewhere, the old date stayed and nothing
// offered to save again.
describe('this device’s last backup is no longer on Drive', () => {
  const last = () => texts().filter((s) => s.startsWith(i18n.t('backup:note.date').split('{{')[0]));

  beforeEach(async () => {
    await harness.seedPerson({ name: 'Amal' });
    await writeBackupState({
      linkedEmail: 'me@example.com',
      lastSyncedFileId: 'gone',
      lastStamp: await harness.store.changeStamp(),
      lastSuccessAt: Date.UTC(2026, 11, 11),
    });
  });

  test('Save a copy shows, and no last backup is claimed', async () => {
    await render();
    expect(texts()).toContain(label('backupNow'));
    expect(texts()).toContain(label('noBackupYet'));
    expect(last()).toEqual([]);
  });

  test('offline: the last backup stays and nothing is offered', async () => {
    driveError = 'offline';
    await render();
    expect(texts()).not.toContain(label('backupNow'));
    expect(texts()).not.toContain(label('noBackupYet'));
    expect(last()).toHaveLength(1);
  });

  test('the permission was taken back too: turning Drive on is offered', async () => {
    driveError = 'permission';
    await render();
    expect(texts()).toContain(i18n.t('backup:status.enable'));
  });
});

test('the actions end the scrolling content, after a spacer that only fills spare height', async () => {
  await linked();
  await harness.seedPerson({ name: 'Amal' });
  await render();
  const scroll = tree!.root.find((n) => n.props?.contentContainerStyle !== undefined);
  const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
  expect(flat(scroll.props.contentContainerStyle)).toMatchObject({ flexGrow: 1 });
  const actions = scroll.find((n) => n.props?.testID === 'account-actions');
  const inActions = actions.findAllByType(Text).map((n) => String(n.props.children));
  expect(inActions).toContain(label('backupNow'));
  expect(inActions).toContain(label('unlink'));
  const siblings = (actions.parent!.props.children as unknown[]).flat() as {
    props?: { style?: unknown; testID?: string };
  }[];
  const spacerAt = siblings.findIndex((c) => flat(c?.props?.style).flexGrow === 1);
  const actionsAt = siblings.findIndex((c) => c?.props?.testID === 'account-actions');
  expect(spacerAt).toBeGreaterThan(-1);
  expect(spacerAt).toBe(actionsAt - 1);
});

test('linked: the Google account sits on top with its name, email and photo', async () => {
  await writeBackupState({
    linkedEmail: 'me@example.com',
    linkedName: 'Zaki',
    linkedPhoto: 'https://lh3.googleusercontent.com/a/photo',
  });
  await render();
  const all = texts();
  expect(all).toContain('Zaki');
  expect(all).toContain('\u2066me@example.com\u2069');
  const photo = tree!.root.find((n) => n.props?.testID === 'google-account-photo');
  expect(photo.props.source).toEqual({ uri: 'https://lh3.googleusercontent.com/a/photo' });
});

test('linked without a name or photo: the email alone and the placeholder avatar', async () => {
  await linked();
  await render();
  expect(texts()).toContain('\u2066me@example.com\u2069');
  expect(tree!.root.findAll((n) => n.props?.testID === 'google-account-photo')).toHaveLength(0);
});

// Zaki, Dec 25: backed up shows an icon and the last date, small and grey.
describe('the backup line in the hero', () => {
  const colors = Object.values(BACKUP_NOTE_COLORS);
  const yesterday = () => Date.now() - 24 * 60 * 60 * 1000;

  test('backed up: a check and the date, with no colour', async () => {
    await writeBackupState({ linkedEmail: 'me@example.com', lastSuccessAt: yesterday() });
    await render();
    const line = statusLine()!;
    expect(line.text).toContain('امبارح');
    expect(line.icon).toBe('cloudCheck');
    expect(colors).not.toContain(line.color);
  });

  test('nothing backed up yet: says so beside a plain cloud', async () => {
    await linked();
    await render();
    const line = statusLine()!;
    expect(line).toMatchObject({ text: label('noBackupYet'), icon: 'cloud' });
    expect(colors).not.toContain(line.color);
  });

  test('a failed backup keeps the last good date, turns the icon red, and says why above the buttons', async () => {
    await harness.seedPerson({ name: 'Amal' });
    await writeBackupState({
      linkedEmail: 'me@example.com',
      lastSuccessAt: yesterday(),
      lastAttemptAt: Date.now(),
      lastError: 'offline',
    });
    await render();
    expect(statusLine()).toMatchObject({ icon: 'cloudOff', color: BACKUP_NOTE_COLORS.failed });
    expect(statusLine()!.text).toContain('امبارح');
    const actions = tree!.root.find((n) => n.props?.testID === 'account-actions');
    const inActions = actions.findAllByType(Text).map((n) => String(n.props.children));
    const why = inActions.indexOf(i18n.t('backup:errors.offline'));
    expect(why).toBeGreaterThan(-1);
    expect(why).toBeLessThan(inActions.indexOf(label('backupNow')));
  });
});

test('sign out is a quiet button, not a red one', async () => {
  await linked();
  await render();
  const signOut = tree!.root.find((n) => n.props?.label === label('unlink') && n.props.variant);
  expect(signOut.props.variant).toBe('outline');
});

test('the restore sheet: outlined cancel at the row start, filled restore at its end', async () => {
  await linked();
  await harness.seedPerson({ name: 'Amal' });
  onDrive = [backup];
  await render();
  const restore = tree!.root.find(
    (n) =>
      typeof n.props?.onPress === 'function' &&
      n.props.label === label('restore') &&
      n.props.variant === 'secondary',
  );
  await act(async () => restore.props.onPress());
  const confirm = tree!.root.find(
    (n) => n.props?.label === i18n.t('backup:restoreConfirm.confirm') && n.props.variant,
  );
  expect(confirm.props.variant).toBe('primary');
  // Unsaved data here: the dialog says it would be lost.
  expect(texts().join(' ')).toContain(i18n.t('backup:restoreConfirm.unsaved'));
  // One row: cancel, then restore (start to end).
  const flat = (n: { props: { style?: unknown } }) =>
    Object.assign({}, ...[n.props.style].flat(Infinity).filter(Boolean));
  let row = confirm.parent!;
  while (flat(row).flexDirection !== 'row') row = row.parent!;
  const buttons = row.findAll(
    (n) => typeof n.props?.label === 'string' && typeof n.props.variant === 'string',
    { deep: false },
  );
  expect(buttons.map((n) => [n.props.label, n.props.variant])).toEqual([
    [i18n.t('backup:restoreConfirm.cancel'), 'outline'],
    [i18n.t('backup:restoreConfirm.confirm'), 'primary'],
  ]);
});

test('an empty phone that links finds the backup on Drive and asks before anything else', async () => {
  onDrive = [backup];
  await render();
  const link = tree!.root.find(
    (n) => typeof n.props?.onPress === 'function' && n.props.label === label('link'),
  );
  await act(async () => link.props.onPress());
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  const all = texts().join(' ');
  expect(all).toContain(i18n.t('backup:restoreConfirm.foundTitle'));
  expect(all).toContain(i18n.t('backup:restoreConfirm.confirm'));
});

test('the hero shows the saved name once, and its button edits it', async () => {
  await harness.store.setProfile({ displayName: 'Zaki', currency: 'EGP' });
  await render();
  expect(texts().filter((s) => s === 'Zaki')).toHaveLength(1);
  const row = nameButton();
  expect(row.props.accessibilityRole).toBe('button');
  expect(row.props.accessibilityLabel).toBe(`${label('nameEditTitle')}, Zaki`);
  expect(row.findAllByType(Icon).map((n) => n.props.name)).toEqual(['pen']);
  await act(async () => row.props.onPress());
  const input = tree!.root.find(
    (n) => n.props?.label === i18n.t('backup:start.nameLabel') && n.props.onChangeText,
  );
  expect(input.props.value).toBe('Zaki');
  await act(async () => input.props.onChangeText('  Zaki Youssef '));
  const save = tree!.root.find(
    (n) =>
      typeof n.props?.onPress === 'function' && n.props.label === i18n.t('backup:screen.nameSave'),
  );
  await act(async () => save.props.onPress());
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  expect((await harness.store.profile()).displayName).toBe('Zaki Youssef');
  expect(texts()).toContain('Zaki Youssef');
});

test('a name that breaks the rule shows why while typing, and a press saves nothing', async () => {
  await harness.store.setProfile({ displayName: 'Zaki', currency: 'EGP' });
  await render();
  const row = nameButton();
  await act(async () => row.props.onPress());
  const input = () =>
    tree!.root.find(
      (n) => n.props?.label === i18n.t('backup:start.nameLabel') && n.props.onChangeText,
    );
  await act(async () => input().props.onChangeText('Zaki!'));
  // The field says why while typing, before any press.
  expect(texts()).toContain(i18n.t('backup:start.nameSymbols'));
  const save = tree!.root.find(
    (n) =>
      typeof n.props?.onPress === 'function' && n.props.label === i18n.t('backup:screen.nameSave'),
  );
  await act(async () => save.props.onPress());
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  expect((await harness.store.profile()).displayName).toBe('Zaki');
  expect(texts()).toContain(i18n.t('backup:start.nameSymbols'));
  expect(input().props.value).toBe('Zaki!');
  expect(texts()).not.toContain(i18n.t('backup:screen.nameSaved'));
});

test('the gesture-bar inset pads the screen, not the scroll content, so a long page never ends under it', async () => {
  mockBottomInset = 34;
  try {
    await linked();
    await render();
    const scroll = tree!.root.findByType(ScrollView);
    const content = StyleSheet.flatten(scroll.props.contentContainerStyle);
    expect(content.paddingBottom).toBeLessThan(34);
    // The scroll area's own box stops above the gesture bar.
    let parent = scroll.parent;
    while (parent && typeof parent.type !== 'string' && !parent.props.style) parent = parent.parent;
    expect(StyleSheet.flatten(parent!.props.style).paddingBottom).toBe(34);
  } finally {
    mockBottomInset = 0;
  }
});

test('a failed restore message clears on sign-out, so the next account starts clean', async () => {
  await linked();
  await harness.seedPerson({ name: 'Amal' });
  onDrive = [backup];
  // The restore fails (a damaged backup).
  await render();
  const pressLabel = async (text: string, variant?: string) => {
    const [node] = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        n.props.label === text &&
        (variant === undefined || n.props.variant === variant),
    );
    await act(async () => node.props.onPress());
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
  };
  downloadImpl = async () => {
    throw new BackupError('corrupt');
  };
  const failed = i18n.t('backup:errors.corrupt');
  await pressLabel(label('restore'), 'secondary');
  await pressLabel(i18n.t('backup:restoreConfirm.confirm'), 'primary');
  expect(texts()).toContain(failed);

  await pressLabel(label('unlink'));
  await pressLabel(i18n.t('backup:unlinkConfirm.confirm'), 'destructive');
  expect(texts()).toContain(label('link'));
  expect(texts()).not.toContain(failed);
});
