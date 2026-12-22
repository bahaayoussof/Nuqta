// 010 Settings + About screens (contracts/settings-ui.md §1–§4, §6): row order, nothing that the
// spec drops, navigation, the read-only version, the appearance control (live + saved), and the
// About credit line exactly as 009 FR-014 wrote it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { Appearance, Linking, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import AboutScreen from '@/app/(app)/about';
import SettingsScreen from '@/app/(app)/(tabs)/settings';
import { Toggle } from '@/design-system/Toggle';
import i18n from '@/i18n';
import { formatTime } from '@/lib/dates';
import * as backupService from '@/services/backup/backupService';
import { resetSecureStoreMock } from '../../mocks/secureStore';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useFocusEffect: () => {},
}));
// jest-expo's expo-constants mock has no expoConfig.version.
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: jest.requireActual('../../../app.json').expo.version } },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// The first test pays for the screen's first render (React, i18n's settings copy, the backup
// and delete sheets). On a CI runner this file already took about 11.5 s on master, and on
// Dec 19 the first test went past Jest's default 5 s and the rest failed after it. Locally the
// whole file runs in about 3 s, so nothing hangs; this only gives that cold start room.
jest.setTimeout(15_000);

const APP_VERSION: string = jest.requireActual('../../../app.json').expo.version;
const CREDIT = 'Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified.';

let qc: QueryClient;
const mounted: ReactTestRenderer[] = [];
let setColorScheme: jest.SpyInstance;

beforeEach(async () => {
  await AsyncStorage.clear();
  // Device state and the backup key live in SecureStore now (L7, M1): clear them too.
  resetSecureStoreMock();
  // 011: Settings loads the language choice; Jest's "phone" is en-US, so pin Arabic.
  await AsyncStorage.setItem('nuqta.language', 'ar');
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  mockPush.mockClear();
  mockBack.mockClear();
  setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
});

afterEach(async () => {
  // Unmount so screen timers (toast) never outlive the test.
  await act(async () => mounted.splice(0).forEach((tree) => tree.unmount()));
  qc.clear();
  jest.restoreAllMocks();
});

/** TanStack notifies observers on a setTimeout(0); let it flush. */
const tick = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const render = async (el: ReactElement) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
    mounted.push(tree);
  });
  await tick();
  return tree;
};

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => String(n.props.children));

const hasText = (node: ReactTestInstance, text: string) =>
  node.findAllByType(Text).some((n) => n.props.children === text);

/** The pressable (composite) whose subtree shows `text`. */
const pressableWith = (tree: ReactTestRenderer, text: string) =>
  tree.root.find(
    (n) => typeof n.props?.onPress === 'function' && n.props.accessibilityRole && hasText(n, text),
  );

/** A segment of one control (011: Appearance and Language both have an Automatic segment). */
const radio = (tree: ReactTestRenderer, label: string, group = 'المظهر') =>
  tree.root
    .find(
      (n) => n.props?.accessibilityRole === 'radiogroup' && n.props.accessibilityLabel === group,
    )
    .find((n) => n.props?.accessibilityRole === 'radio' && hasText(n, label));

describe('Settings: app lock (Dec 22)', () => {
  const authMock = LocalAuthentication.authenticateAsync as jest.Mock;
  const levelMock = LocalAuthentication.getEnrolledLevelAsync as jest.Mock;
  beforeEach(() => {
    authMock.mockReset().mockResolvedValue({ success: true });
    levelMock.mockReset().mockResolvedValue(3);
  });
  const lockSwitch = (tree: ReactTestRenderer) => tree.root.findByType(Toggle);
  const flip = async (tree: ReactTestRenderer, on: boolean) => {
    await act(async () => lockSwitch(tree).props.onValueChange(on));
    await tick();
    await tick();
  };

  test('on: asks for the phone lock first, then saves and shows it on', async () => {
    const tree = await render(<SettingsScreen />);
    expect(lockSwitch(tree).props.value).toBe(false);
    await flip(tree, true);
    expect(authMock).toHaveBeenCalledWith(
      expect.objectContaining({ promptMessage: i18n.t('settings:appLock.confirmPrompt') }),
    );
    expect(await AsyncStorage.getItem('nuqta.appLock')).toBe('immediate');
    expect(lockSwitch(tree).props.value).toBe(true);
  });

  test('off asks too; a cancelled prompt changes nothing and says nothing', async () => {
    await AsyncStorage.setItem('nuqta.appLock', '1h');
    const tree = await render(<SettingsScreen />);
    expect(lockSwitch(tree).props.value).toBe(true);
    authMock.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    await flip(tree, false);
    expect(await AsyncStorage.getItem('nuqta.appLock')).toBe('1h');
    expect(lockSwitch(tree).props.value).toBe(true);
    expect(texts(tree)).not.toContain(i18n.t('settings:appLock.failed'));
    await flip(tree, false);
    expect(await AsyncStorage.getItem('nuqta.appLock')).toBeNull();
    expect(lockSwitch(tree).props.value).toBe(false);
  });

  test('"Lock when" shows only with the lock on, and its sheet saves the picked time', async () => {
    const tree = await render(<SettingsScreen />);
    const whenLabel = i18n.t('settings:rows.lockAfter');
    expect(texts(tree)).not.toContain(whenLabel);
    await flip(tree, true);
    expect(texts(tree)).toContain(whenLabel);
    expect(texts(tree)).toContain(i18n.t('settings:appLock.after.immediate'));
    await act(async () => pressableWith(tree, whenLabel).props.onPress());
    await tick();
    const choices = [
      i18n.t('settings:appLock.after.immediate'),
      i18n.t('settings:appLock.after.15m'),
      i18n.t('settings:appLock.after.1h'),
      i18n.t('settings:appLock.after.close'),
    ];
    const radios = tree.root.findAll(
      (n) => n.props?.accessibilityRole === 'radio' && typeof n.props.onPress === 'function',
    );
    for (const label of choices) expect(radios.some((r) => hasText(r, label))).toBe(true);
    const fifteen = radios.find((r) => hasText(r, choices[1]))!;
    authMock.mockClear();
    await act(async () => fifteen.props.onPress());
    await tick();
    expect(authMock).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('nuqta.appLock')).toBe('15m');
    expect(texts(tree)).toContain(choices[1]);
  });

  test('no screen lock on the phone: explains it under the card, nothing is asked or saved', async () => {
    levelMock.mockResolvedValue(0);
    const tree = await render(<SettingsScreen />);
    await flip(tree, true);
    expect(authMock).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('nuqta.appLock')).toBeNull();
    expect(lockSwitch(tree).props.value).toBe(false);
    expect(texts(tree)).toContain(i18n.t('settings:appLock.noScreenLock'));
  });
});

describe('Settings screen', () => {
  test('(a) every row in order, labels only over 2+ rows; no account or sync rows', async () => {
    const tree = await render(<SettingsScreen />);
    // Labels via i18n so a copy change does not break the order check.
    const k = (key: string) => i18n.t(`settings:${key}`);
    const expected = [
      k('rows.account'),
      k('sections.preferences'),
      k('rows.appearance'),
      k('appearance.system'),
      k('appearance.light'),
      k('appearance.dark'),
      k('rows.language'),
      k('language.ar'),
      k('language.en'),
      k('sections.privacy'),
      k('rows.appLock'),
      k('rows.privacy'),
      k('sections.about'),
      k('rows.about'),
      // The app tour again sits under About, not in the first card (owner, Dec 17).
      k('rows.homeTour'),
      k('rows.support'),
      k('rows.deleteAccount'),
    ];
    expect(texts(tree).filter((s) => expected.includes(s))).toEqual(expected);
    expect(texts(tree)).not.toContain('تصدير البيانات');
    expect(texts(tree)).not.toContain('لسه هيتعمل');
  });

  // 011: Language is a working control now (tests/integration/settings/language-switch.test.tsx).
  test('(b) the privacy policy opens the in-app policy screen, not the browser', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await render(<SettingsScreen />);
    await act(async () => pressableWith(tree, 'سياسة الخصوصية').props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/privacy']]);
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  test('(b) Help and support opens the support form', async () => {
    const tree = await render(<SettingsScreen />);
    await act(async () => pressableWith(tree, 'الدعم والمساعدة').props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/support']]);
    expect(texts(tree)).not.toContain('لسه هيتعمل');
  });

  test('(b) the Account row opens the Google account and backup screen', async () => {
    const tree = await render(<SettingsScreen />);
    await act(async () => pressableWith(tree, i18n.t('settings:rows.account')).props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/backup']]);
    expect(texts(tree)).not.toContain('لسه هيتعمل');
  });

  test('(c) the header has no screen icon and no account button', async () => {
    const tree = await render(<SettingsScreen />);
    expect(tree.root.findAll((n) => n.props?.name === 'settings')).toHaveLength(0);
    // The one control labelled "Account" is the Account row in the list, not a header button.
    const accountButtons = tree.root.findAll(
      (n) =>
        n.props?.accessibilityLabel === i18n.t('settings:rows.account') &&
        typeof n.props?.onPress === 'function',
    );
    const handlers = new Set(accountButtons.map((n) => n.props.onPress));
    expect(handlers.size).toBe(1);
    await act(async () => accountButtons[0].props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/backup']]);
  });

  test('(d) About row opens About', async () => {
    const tree = await render(<SettingsScreen />);
    await act(async () => pressableWith(tree, i18n.t('settings:rows.about')).props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/(app)/about');
  });

  test('(e) no Version row in Settings (the version is on About)', async () => {
    const all = texts(await render(<SettingsScreen />));
    expect(all.some((x) => x.includes(APP_VERSION))).toBe(false);
  });

  test('(f) the stored choice is selected; nothing stored → Automatic', async () => {
    let tree = await render(<SettingsScreen />);
    expect(radio(tree, 'تلقائي').props.accessibilityState.checked).toBe(true);
    expect(radio(tree, 'فاتح').props.accessibilityState.checked).toBe(false);
    await act(async () => tree.unmount());

    qc.clear();
    await AsyncStorage.setItem('nuqta.appearance', 'light');
    tree = await render(<SettingsScreen />);
    expect(radio(tree, 'فاتح').props.accessibilityState.checked).toBe(true);
    expect(radio(tree, 'تلقائي').props.accessibilityState.checked).toBe(false);
  });

  test('(g) Dark applies at once, is saved, and becomes selected', async () => {
    const tree = await render(<SettingsScreen />);
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    setItem.mockClear();
    await act(async () => radio(tree, 'داكن').props.onPress());
    await tick();
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');
    expect(setItem).toHaveBeenCalledWith('nuqta.appearance', 'dark');
    expect(radio(tree, 'داكن').props.accessibilityState.checked).toBe(true);
  });
});

// 2026-12-18: the Account row is its title only; a one-line note above the card says when the
// last backup was (green / amber) or that it failed (red, tap to retry). Exact Arabic copy.
describe('Settings backup note', () => {
  const ATTEMPT = Date.UTC(2026, 11, 16, 20, 5);
  /** Noon, `daysAgo` calendar days before today (no flake around midnight). */
  const noon = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(12, 0, 0, 0);
    return d.getTime();
  };
  const putState = (state: object) =>
    AsyncStorage.setItem(
      'nuqta.backup',
      JSON.stringify({ linkedEmail: 'me@example.com', ...state }),
    );
  const noteOf = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => n.props?.testID === 'backup-note' && n.props.accessibilityRole);
  const iconTone = (tree: ReactTestRenderer) =>
    tree.root
      .findAll((n) => String(n.props?.testID ?? '').startsWith('backup-note-icon-'))
      .map((n) => n.props.testID)[0];

  test('no Google account: no note, and the row shows its title only', async () => {
    const tree = await render(<SettingsScreen />);
    expect(noteOf(tree)).toHaveLength(0);
    const row = pressableWith(tree, i18n.t('settings:rows.account'));
    expect(row.findAllByType(Text)).toHaveLength(1);
  });

  test('backed up today: green, with the time, and not tappable', async () => {
    const today = noon(0);
    await putState({ lastSuccessAt: today, lastAttemptAt: today });
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain(`آخر نسخة: النهارده، ${formatTime(today, 'ar')}`);
    expect(iconTone(tree)).toBe('backup-note-icon-ok');
    expect(noteOf(tree)[0].props.accessibilityRole).toBe('text');
    // The row keeps its title only.
    const row = pressableWith(tree, i18n.t('settings:rows.account'));
    expect(row.findAllByType(Text)).toHaveLength(1);
  });

  test('older than 3 days: amber', async () => {
    const old = noon(4);
    await putState({ lastSuccessAt: old, lastAttemptAt: old });
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain('آخر نسخة: من 4 أيام');
    expect(iconTone(tree)).toBe('backup-note-icon-stale');
  });

  test('failed: red, and a tap backs up again', async () => {
    await putState({ lastSuccessAt: ATTEMPT - 1000, lastAttemptAt: ATTEMPT, lastError: 'offline' });
    const backupNow = jest
      .spyOn(backupService, 'backupNow')
      .mockResolvedValue({ kind: 'backed_up' } as never);
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain('النسخة ما اتحفظتش. دوس عشان تحاول تاني');
    expect(iconTone(tree)).toBe('backup-note-icon-failed');
    await act(async () => noteOf(tree)[0].props.onPress());
    await tick();
    expect(backupNow).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  test('permission missing: the row and the retry open Google’s consent, never the screen', async () => {
    await putState({ lastError: 'permission' });
    const enable = jest
      .spyOn(backupService, 'enableDrive')
      .mockResolvedValue({ kind: 'backed_up' } as never);
    const tree = await render(<SettingsScreen />);
    expect(iconTone(tree)).toBe('backup-note-icon-failed');
    await act(async () => pressableWith(tree, i18n.t('settings:rows.account')).props.onPress());
    await tick();
    expect(enable).toHaveBeenCalledTimes(1);
    await act(async () => noteOf(tree)[0].props.onPress());
    await tick();
    expect(enable).toHaveBeenCalledTimes(2);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

// 2026-12-17: Delete account sits alone, in red, at the very bottom; it only opens a sheet,
// and the sheet's confirm must be held (HoldToConfirmButton has its own test).
describe('Settings danger zone', () => {
  const sheetTitle = () => i18n.t('settings:deleteAccount.title');

  test('the last row is Delete account, and it opens the confirmation, deleting nothing', async () => {
    const remove = jest.spyOn(backupService, 'deleteAccount');
    const tree = await render(<SettingsScreen />);
    const rows = texts(tree);
    expect(rows.indexOf(i18n.t('settings:rows.deleteAccount'))).toBeGreaterThan(
      rows.indexOf(i18n.t('settings:rows.support')),
    );
    expect(texts(tree)).not.toContain(sheetTitle());

    await act(async () =>
      pressableWith(tree, i18n.t('settings:rows.deleteAccount')).props.onPress(),
    );
    await tick();
    expect(texts(tree)).toContain(sheetTitle());
    expect(
      texts(tree).some((s) => s.includes(i18n.t('settings:deleteAccount.bodyDeviceOnly'))),
    ).toBe(true);
    expect(texts(tree)).toContain(i18n.t('settings:deleteAccount.irreversible'));
    expect(texts(tree)).toContain(i18n.t('settings:deleteAccount.cancel'));
    expect(texts(tree)).toContain(i18n.t('settings:deleteAccount.holdHint'));
    expect(remove).not.toHaveBeenCalled();
  });

  test('signed in: the sheet says the Drive backups go too; confirming deletes once', async () => {
    await AsyncStorage.setItem('nuqta.backup', JSON.stringify({ linkedEmail: 'me@example.com' }));
    const remove = jest.spyOn(backupService, 'deleteAccount').mockResolvedValue(undefined);
    const tree = await render(<SettingsScreen />);
    await act(async () =>
      pressableWith(tree, i18n.t('settings:rows.deleteAccount')).props.onPress(),
    );
    await tick();
    expect(texts(tree).some((s) => s.includes(i18n.t('settings:deleteAccount.body')))).toBe(true);
    const hold = tree.root.find((n) => n.props?.testID === 'hold-to-confirm' && n.props.onPressIn);
    await act(async () =>
      hold.props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }),
    );
    await tick();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('About screen', () => {
  test('(h) app name, credits heading and the exact credit line', async () => {
    const tree = await render(<AboutScreen />);
    const all = texts(tree);
    expect(all).toContain('نُقْطَة');
    expect(all).toContain('حقوق الأيقونات');
    expect(all).toContain(CREDIT);
  });

  test('(h2) the four description paragraphs sit between the app name and the credit heading', async () => {
    const ar = jest.requireActual('@/i18n/locales/ar/settings.json');
    const all = texts(await render(<AboutScreen />));
    const paragraphs = [ar.about.p1, ar.about.p2, ar.about.p3, ar.about.p4];
    expect(paragraphs[3]).toBe('نُقْطَة دفتر النقوط بتاعك.');
    const at = paragraphs.map((p) => all.indexOf(p));
    expect(at.every((i) => i > all.indexOf('نُقْطَة'))).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[3]).toBeLessThan(all.indexOf('حقوق الأيقونات'));
    const en = jest.requireActual('@/i18n/locales/en/settings.json');
    expect(en.about.p4).toBe('Nuqta is your gift-money book.');
  });

  test('(h3) the app version, x.y.z only, is the last line, under the credit', async () => {
    const all = texts(await render(<AboutScreen />));
    expect(all[all.length - 1]).toBe(i18n.t('settings:about.version', { version: APP_VERSION }));
    expect(all[all.length - 1]).toContain(APP_VERSION);
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(all.indexOf(CREDIT)).toBe(all.length - 2);
  });

  test('(i) Back returns', async () => {
    const tree = await render(<AboutScreen />);
    const back = tree.root.find(
      (n) => typeof n.props?.onPress === 'function' && n.props.accessibilityLabel === 'رجوع',
    );
    await act(async () => back.props.onPress());
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('(j) credit is identical in ar and en; en About row is "About Nuqta"', () => {
    const ar = jest.requireActual('@/i18n/locales/ar/settings.json');
    const en = jest.requireActual('@/i18n/locales/en/settings.json');
    expect(ar.about.credit).toBe(CREDIT);
    expect(en.about.credit).toBe(CREDIT);
    expect(en.rows.about).toBe('About Nuqta');
  });
});
