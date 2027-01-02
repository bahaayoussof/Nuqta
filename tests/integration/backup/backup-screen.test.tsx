// The Account screen (Zaki's design, Dec 25): the photo, name and email in the hero, the header's
// pen for the name, the hero's sync row with the one step syncing needs now, and at the bottom "Restore"
// when Drive holds a backup with data that this device does not already have, and "Sign out"
// whenever Google is linked.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PixelRatio, ScrollView, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import BackupScreen from '@/app/(app)/backup';
import { setBackupDeps } from '@/services/backup/backupService';
import { writeBackupState } from '@/services/backup/deviceState';
import { BackupError } from '@/services/backup/errors';
import type { DriveBackup } from '@/services/backup/driveClient';
import i18n from '@/i18n';
import { colorsLight } from '@/theme/palette';
import { Icon } from '@/components/Icon';
import { Wordmark } from '@/components/Wordmark';
import { useConflictSheet } from '@/features/backup/useBackup';
import { BACKUP_NOTE_COLORS } from '@/features/backup/backupCloud';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';
import { resetSecureStoreMock } from '../../mocks/secureStore';

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));
let mockScreen = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockScreen,
}));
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
let listImpl: (() => Promise<DriveBackup[]>) | null;
let downloadImpl: (...args: unknown[]) => Promise<unknown> = async () => undefined;
let harness: LocalHarness;
const link = jest.fn(async () => ({
  email: 'me@example.com',
  name: 'Zaki' as string | null,
  photo: null,
  driveGranted: true,
}));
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
  listImpl = null;
  downloadImpl = async () => undefined;
  harness = await openLocalHarness();
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  setBackupDeps({
    auth: {
      link,
      profile: jest.fn(async () => {
        throw new Error('offline');
      }),
      accessToken: jest.fn(),
      invalidate: jest.fn(),
      unlink: jest.fn(),
    },
    drive: {
      list: async () => {
        if (listImpl) return listImpl();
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
    isOnline: () => true,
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
const syncLabel = (key: string) => i18n.t(`backup:sync.${key}`);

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

const flat = (n: { props: { style?: unknown } }) =>
  StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;
/** The header's pen. */
const nameButton = () =>
  tree!.root.find(
    (n) =>
      n.props?.accessibilityLabel === label('nameEditTitle') &&
      typeof n.props.onPress === 'function' &&
      n.props.icon === 'pen',
  );
/** What the sync row shows, or null without one. */
const syncRow = () => {
  const [card] = tree!.root.findAll((n) => n.props?.testID === 'sync-row');
  if (!card) return null;
  const text = (id: string) => {
    const [node] = card.findAll((n) => n.props?.testID === id);
    return node ? String(node.props.children) : null;
  };
  const icon = card.findByType(Icon).props;
  const [button] = card.findAll((n) => typeof n.props?.label === 'string' && n.props.size);
  return {
    last: text('sync-last'),
    reason: text('sync-reason'),
    // Read out by TalkBack: the title, the last backup and, when all is saved, "Synced".
    spoken: card.findAll((n) => n.props?.testID === 'sync-last')[0]?.props
      .accessibilityLabel as string,
    icon: icon.name as string,
    color: icon.color as string,
    button: (button?.props.label as string | undefined) ?? null,
    props: button?.props,
    texts: card.findAllByType(Text).map((n) => String(n.props.children)),
  };
};
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
};

const linked = () => writeBackupState({ linkedEmail: 'me@example.com' });

test('not linked: the name to write, no email or sync card, and only the Google button', async () => {
  await render();
  expect(texts()).toContain(label('link'));
  expect(texts()).toContain(label('nameEmpty'));
  expect(texts().filter((s) => s.includes('@'))).toEqual([]);
  expect(syncRow()).toBeNull();
  for (const key of ['restore', 'unlink']) expect(texts()).not.toContain(label(key));
});

test('linked, empty notebook, nothing on Drive: only Sign out', async () => {
  await linked();
  await render();
  expect(texts()).toContain(label('unlink'));
  expect(texts()).not.toContain(label('restore'));
  // Nothing to back up: neither a button nor a claim that it is synced.
  expect(syncRow()).toMatchObject({
    last: label('noBackupYet'),
    icon: 'cloud',
    button: null,
    spoken: `${syncLabel('title')}, ${label('noBackupYet')}`,
  });
});

test('unsaved data shows Sync in the row; a backup on Drive shows Restore before Sign out', async () => {
  await linked();
  await harness.seedPerson({ name: 'Amal' });
  onDrive = [backup];
  await render();
  expect(syncRow()).toMatchObject({ button: syncLabel('now'), reason: null });
  expect(syncRow()!.spoken).not.toContain(syncLabel('done'));
  const all = texts();
  expect(all).toContain(label('restore'));
  expect(all.indexOf(syncLabel('now'))).toBeLessThan(all.indexOf(label('restore')));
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

test('data already on Drive: a green cloud, no word and no button; TalkBack says it is synced', async () => {
  await harness.seedPerson({ name: 'Amal' });
  await writeBackupState({
    linkedEmail: 'me@example.com',
    lastStamp: await harness.store.changeStamp(),
    lastSuccessAt: Date.UTC(2026, 11, 12),
  });
  await render();
  expect(syncRow()).toMatchObject({
    button: null,
    spoken: `${syncLabel('title')}, ${syncRow()!.last}, ${syncLabel('done')}`,
    icon: 'cloudCheck',
    color: BACKUP_NOTE_COLORS.ok,
  });
  expect(texts()).not.toContain(syncLabel('done'));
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

  test('Sync shows, and no last backup is claimed', async () => {
    await render();
    expect(syncRow()).toMatchObject({ button: syncLabel('now'), last: label('noBackupYet') });
    expect(last()).toEqual([]);
  });

  test('offline: the last backup stays and nothing is offered', async () => {
    driveError = 'offline';
    await render();
    expect(syncRow()!.button).toBeNull();
    expect(texts()).not.toContain(label('noBackupYet'));
    expect(last()).toHaveLength(1);
  });

  test('the permission was taken back too: turning Drive on is offered', async () => {
    driveError = 'permission';
    await render();
    expect(syncRow()).toMatchObject({
      button: syncLabel('enable'),
      reason: i18n.t('backup:reasons.permission'),
      icon: 'cloudOff',
    });
  });
});

test('the actions end the scrolling content, after a spacer that only fills spare height', async () => {
  await linked();
  await harness.seedPerson({ name: 'Amal' });
  await render();
  const scroll = tree!.root.find((n) => n.props?.contentContainerStyle !== undefined);
  const flatten = (style: unknown) => StyleSheet.flatten(style as never) as { flexGrow?: number };
  expect(flatten(scroll.props.contentContainerStyle)).toMatchObject({ flexGrow: 1 });
  const actions = scroll.find((n) => n.props?.testID === 'account-actions');
  const inActions = actions.findAllByType(Text).map((n) => String(n.props.children));
  expect(inActions).toEqual([label('unlink')]);
  const siblings = (actions.parent!.props.children as unknown[]).flat() as {
    props?: { style?: unknown; testID?: string };
  }[];
  const spacerAt = siblings.findIndex((c) => flatten(c?.props?.style)?.flexGrow === 1);
  const actionsAt = siblings.findIndex((c) => c?.props?.testID === 'account-actions');
  expect(spacerAt).toBeGreaterThan(-1);
  expect(spacerAt).toBe(actionsAt - 1);
});

test('linked: the Google account sits on top with its name, email and photo', async () => {
  await writeBackupState({
    linkedEmail: 'me@example.com',
    linkedName: 'Zaki',
    linkedPhoto: 'https://lh3.googleusercontent.com/a/photo=s96-c',
  });
  await render();
  const all = texts();
  expect(all).toContain('Zaki');
  expect(all).toContain('\u2066me@example.com\u2069');
  const photo = tree!.root.find((n) => n.props?.testID === 'google-account-photo');
  // Asked for in the size it is drawn at.
  const px = PixelRatio.getPixelSizeForLayoutSize(88);
  expect(photo.props.href).toEqual({
    uri: `https://lh3.googleusercontent.com/a/photo=s${px}-c`,
  });
});

test('linked without a name or photo: the email alone and the placeholder avatar', async () => {
  await linked();
  await render();
  expect(texts()).toContain('\u2066me@example.com\u2069');
  expect(tree!.root.findAll((n) => n.props?.testID === 'google-account-photo')).toHaveLength(0);
});

// Zaki, Jan 2: syncing is the hero's last row, its one step a link.
describe('the sync row', () => {
  const yesterday = () => Date.now() - 24 * 60 * 60 * 1000;

  test('a failed backup keeps the last good date, says why in red, and offers to try again', async () => {
    await harness.seedPerson({ name: 'Amal' });
    await writeBackupState({
      linkedEmail: 'me@example.com',
      lastSuccessAt: yesterday(),
      lastAttemptAt: Date.now(),
      lastError: 'offline',
    });
    await render();
    expect(syncRow()).toMatchObject({
      icon: 'cloudOff',
      color: BACKUP_NOTE_COLORS.failed,
      reason: i18n.t('backup:errors.offline'),
      button: syncLabel('retry'),
    });
    expect(syncRow()!.last).toContain('امبارح');
    // Said once, in the row.
    expect(texts().filter((s) => s === i18n.t('backup:errors.offline'))).toHaveLength(1);
  });

  test('a conflict: the row says so and its link opens the choice again', async () => {
    await harness.seedPerson({ name: 'Amal' });
    await writeBackupState({
      linkedEmail: 'me@example.com',
      lastSuccessAt: yesterday(),
      conflict: { fileId: 'other', createdAt: yesterday() },
    });
    useConflictSheet.getState().setDismissed(true);
    await render();
    expect(syncRow()).toMatchObject({
      reason: i18n.t('backup:conflict.syncReason'),
      button: i18n.t('backup:conflict.merge'),
      icon: 'cloud',
    });
    await act(async () => syncRow()!.props!.onPress());
    expect(useConflictSheet.getState().dismissed).toBe(false);
  });

  test('it is inside the hero, under the photo and name, and no higher with its link', async () => {
    await linked();
    await render();
    const hero = () =>
      tree!.root.find((n) => n.props?.testID === 'account-hero' && typeof n.type === 'string');
    const parts = () =>
      hero()
        .findAll(
          (n) => typeof n.type === 'string' && /^(account-identity|sync-row)$/.test(n.props.testID),
        )
        .map((n) => n.props.testID);
    expect(parts()).toEqual(['account-identity', 'sync-row']);
    const line = () =>
      flat(tree!.root.find((n) => n.props?.testID === 'sync-line' && typeof n.type === 'string'));
    const without = line().minHeight;
    expect(syncRow()!.button).toBeNull();
    // The caption's line and a small button's padding.
    expect(without).toBe(28);
    await act(async () => tree!.unmount());
    qc.clear();
    await harness.seedPerson({ name: 'Amal' });
    await render();
    expect(syncRow()!.button).toBe(syncLabel('now'));
    expect(line().minHeight).toBe(without);
  });

  test('the step is a bold link in the primary colour: no fill, border or underline', async () => {
    await linked();
    await harness.seedPerson({ name: 'Amal' });
    await render();
    expect(syncRow()!.props).toMatchObject({ variant: 'link' });
    const [words] = tree!.root
      .find((n) => n.props?.testID === 'sync-row' && typeof n.type === 'string')
      .findAll((n) => n.type === Text && n.props.children === syncLabel('now'));
    expect(flat(words)).toMatchObject({ color: colorsLight.primary, fontWeight: '700' });
    expect(flat(words).textDecorationLine).toBeUndefined();
  });

  test('the hero has no نُقْطة behind the account', async () => {
    await linked();
    await render();
    expect(tree!.root.findAllByType(Wordmark)).toHaveLength(0);
  });

  test('two Nuqta folders on Drive: the warning is in the row, beside its normal state', async () => {
    await harness.seedPerson({ name: 'Amal' });
    await writeBackupState({ linkedEmail: 'me@example.com', driveFolderDuplicate: true });
    await render();
    expect(syncRow()!.texts).toContain(label('folderDuplicate'));
    expect(syncRow()!.button).toBe(syncLabel('now'));
  });

  test('while it runs the link is busy, and the bottom buttons wait', async () => {
    await linked();
    await harness.seedPerson({ name: 'Amal' });
    await render();
    let answer: (() => void) | undefined;
    const waiting = new Promise<void>((resolve) => {
      answer = resolve;
    });
    listImpl = async () => {
      await waiting;
      throw new BackupError('drive_full');
    };
    await act(async () => syncRow()!.props!.onPress());
    await settle();
    expect(syncRow()!.props).toMatchObject({ loading: true, disabled: true });
    const signOut = () =>
      tree!.root.find((n) => n.props?.label === label('unlink') && n.props.variant);
    expect(signOut().props.disabled).toBe(true);
    await act(async () => answer!());
    await settle();
    expect(syncRow()).toMatchObject({
      reason: i18n.t('backup:errors.driveFull'),
      button: syncLabel('retry'),
    });
    expect(signOut().props.disabled).toBe(false);
  });

  test('a backup made after midnight, with the screen open since before it, reads as today', async () => {
    await harness.seedPerson({ name: 'Amal' });
    const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
    await writeBackupState({
      linkedEmail: 'me@example.com',
      lastStamp: await harness.store.changeStamp(),
      lastSuccessAt: tomorrow,
    });
    await render();
    expect(syncRow()!.last).toContain('النهارده');
  });
});

describe('the bottom buttons', () => {
  const buttons = () => flat(tree!.root.find((n) => n.props?.testID === 'account-buttons'));
  const at = (width: number, fontScale = 1) => {
    mockScreen = { ...mockScreen, width, fontScale };
  };
  afterEach(() => at(390));

  test('two share a row, one takes it all, and large text stacks them', async () => {
    await linked();
    await render();
    expect(buttons().flexDirection).toBeUndefined();
    await act(async () => tree!.unmount());

    onDrive = [backup];
    await render();
    expect(buttons().flexDirection).toBe('row');
    await act(async () => tree!.unmount());

    at(390, 1.5);
    await render();
    expect(buttons().flexDirection).toBeUndefined();
  });

  // Zaki's phone (Dec 26), 360 wide: the long label took two lines, and the halves were not equal.
  test('two equal halves on a narrow phone, with a short label for each', async () => {
    at(360);
    await linked();
    onDrive = [backup];
    await render();
    const halves = tree!.root
      .find((n) => n.props?.testID === 'account-buttons' && typeof n.type === 'string')
      .children.map((c) => (flat(c as never) as { flex?: number }).flex);
    expect(halves).toEqual([1, 1]);
    expect(texts()).toEqual(expect.arrayContaining(['رجّع النسخة', 'تسجيل الخروج']));
  });

  test('English: the restore button is one short word', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    await linked();
    onDrive = [backup];
    await render();
    expect(texts()).toEqual(expect.arrayContaining(['Restore', 'Sign out', 'No backup yet']));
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
    // The screen's own button has the same words.
    (n) =>
      n.props?.label === i18n.t('backup:restoreConfirm.confirm') &&
      n.props.variant &&
      n.props.variant !== restore.props.variant,
  );
  expect(confirm.props.variant).toBe('primary');
  // Unsaved data here: the dialog says it would be lost.
  expect(texts().join(' ')).toContain(i18n.t('backup:restoreConfirm.unsaved'));
  // One row: cancel, then restore (start to end).
  let row = confirm.parent!;
  while (flat(row)?.flexDirection !== 'row') row = row.parent!;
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

test('one Google button; closing the account list leaves the screen as it was', async () => {
  link.mockClear();
  link.mockRejectedValueOnce(new BackupError('cancelled'));
  await render();
  const before = texts();
  expect(before).not.toContain('حساب تاني أو جديد');
  const button = tree!.root.find(
    (n) => n.props?.label === i18n.t('backup:screen.link') && typeof n.props.onPress === 'function',
  );
  await act(async () => button.props.onPress());
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(link).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual(before);
});

test('the hero shows the saved name once, and the header pen edits it, and only it', async () => {
  await harness.store.setProfile({ displayName: 'Zaki', currency: 'EGP' });
  await render();
  expect(texts().filter((s) => s === 'Zaki')).toHaveLength(1);
  await act(async () => nameButton().props.onPress());
  // One field, the name: the email is never edited.
  expect(tree!.root.findAll((n) => n.props?.label && n.props.onChangeText)).toHaveLength(1);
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

test('no name yet: tapping the hero placeholder opens the name to write', async () => {
  await render();
  const placeholder = tree!.root.find(
    (n) => n.props?.testID === 'account-name' && typeof n.props.onPress === 'function',
  );
  await act(async () => placeholder.props.onPress());
  expect(
    tree!.root.findAll(
      (n) => n.props?.label === i18n.t('backup:start.nameLabel') && n.props.onChangeText,
    ).length,
  ).toBeGreaterThan(0);
});
