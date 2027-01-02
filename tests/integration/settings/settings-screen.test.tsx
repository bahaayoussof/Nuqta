// 010 Settings + About screens (contracts/settings-ui.md §1–§4, §6): row order, nothing that the
// spec drops, navigation, the read-only version, the appearance control (live + saved), and the
// About credit line exactly as 009 FR-014 wrote it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import type { ReactElement } from 'react';
import { Appearance, Linking, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Svg from 'react-native-svg';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import AboutScreen from '@/app/(app)/about';
import SettingsScreen from '@/app/(app)/(tabs)/settings';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SettingsRow } from '@/components/SettingsRow';
import { Wordmark } from '@/components/Wordmark';
import { FadedAvatar } from '@/features/backup/FadedAvatar';
import i18n from '@/i18n';
import { formatTime } from '@/lib/dates';
import * as backupService from '@/services/backup/backupService';
import { resetSecureStoreMock } from '../../mocks/secureStore';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
/** Focus effects of the screen, to run as when the tab comes into view again. */
const mockFocus = new Set<() => void>();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, dismissTo: mockDismissTo }),
  useFocusEffect: (effect: () => void) => {
    mockFocus.add(effect);
  },
}));
// jest-expo's expo-constants mock has no expoConfig.version.
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: jest.requireActual('../../../app.json').expo.version } },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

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
  mockFocus.clear();
  mockPush.mockClear();
  mockBack.mockClear();
  mockDismissTo.mockClear();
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

const texts = (tree: ReactTestRenderer | ReactTestInstance) =>
  ('root' in tree ? tree.root : tree).findAllByType(Text).map((n) => String(n.props.children));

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

const hero = (tree: ReactTestRenderer) =>
  tree.root.find((n) => n.props?.testID === 'settings-hero' && n.props.onPress);

describe('Settings screen', () => {
  test('(a) every row in order, under its heading', async () => {
    const tree = await render(<SettingsScreen />);
    // Labels via i18n so a copy change does not break the order check.
    const k = (key: string) => i18n.t(`settings:${key}`);
    expect(texts(tree)).toEqual([
      i18n.t('common:nav.settings'),
      k('rows.account'),
      i18n.t('backup:screen.link'),
      'التفضيلات',
      k('rows.appearance'),
      k('appearance.system'),
      k('appearance.light'),
      k('appearance.dark'),
      k('rows.language'),
      k('language.ar'),
      k('language.en'),
      k('rows.notifications'),
      'بياناتك',
      k('rows.import'),
      k('rows.export'),
      'التطبيق',
      `الإصدار \u2066${APP_VERSION}\u2069`,
      'بحث عن تحديث',
      k('rows.about'),
      // Last, red words alone (Zaki, Dec 27).
      k('rows.deleteAccount'),
    ]);
    const headings = tree.root
      .findAllByType(Text)
      .filter((n) => n.props.accessibilityRole === 'header')
      .map((n) => n.props.children);
    expect(headings).toEqual(expect.arrayContaining(['التفضيلات', 'بياناتك', 'التطبيق']));
  });

  // 011: Language is a working control now (tests/integration/settings/language-switch.test.tsx).
  test('(b) the tour, support and privacy rows are gone: they live on About (Zaki, Dec 27)', async () => {
    const all = texts(await render(<SettingsScreen />));
    expect(all).not.toContain('شرح التطبيق');
    expect(all).not.toContain('الدعم والمساعدة');
    expect(all).not.toContain('سياسة الخصوصية');
  });

  test('(b) the hero opens the Google account and backup screen', async () => {
    const tree = await render(<SettingsScreen />);
    expect(hero(tree).props.accessibilityRole).toBe('button');
    await act(async () => hero(tree).props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/backup']]);
  });

  test('(b) Your data: import opens the import screen; export saves from its own row', async () => {
    const tree = await render(<SettingsScreen />);
    await act(async () => pressableWith(tree, 'استيراد من شيت').props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/sheet-import']]);
    expect(texts(tree)).toContain('تصدير الشيت');
    expect(texts(tree)).not.toContain('دفتر النقطة في شيت');
  });

  // Zaki, Dec 28: no row has an icon; the account hero keeps its picture.
  test('(c) no row of the three groups has an icon', async () => {
    const tree = await render(<SettingsScreen />);
    const rows = tree.root.findAllByType(SettingsRow);
    expect(rows.map((row) => row.props.icon)).toEqual([undefined, undefined, undefined, undefined]);
    // What is left: the chevrons of import and About. Export has nothing to open yet.
    const names = rows.flatMap((row) => row.findAllByType(Icon).map((i) => i.props.name));
    expect(names).toEqual(['chevronLeft', 'chevronLeft']);
    expect(
      tree.root
        .find((n) => n.props?.testID === 'update-row' && n.type === View)
        .findAllByType(Icon),
    ).toHaveLength(0);
  });

  test('(c) the header has no screen icon', async () => {
    const tree = await render(<SettingsScreen />);
    expect(tree.root.findAll((n) => n.props?.name === 'settings')).toHaveLength(0);
  });

  test('(d) About row opens About', async () => {
    const tree = await render(<SettingsScreen />);
    await act(async () => pressableWith(tree, i18n.t('settings:rows.about')).props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/(app)/about');
  });

  test('(d) the rows are 46 high, so that the screen shows whole with Your data; the same row elsewhere keeps its 54', async () => {
    const tree = await render(<SettingsScreen />);
    const rows = tree.root.findAllByType(SettingsRow);
    expect(rows).toHaveLength(4);
    const heightOf = (row: ReactTestInstance) => {
      const [box] = row.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole);
      const { padding, paddingVertical } = StyleSheet.flatten(box.props.style);
      return 22 + 2 * (paddingVertical ?? padding);
    };
    expect(new Set(rows.map(heightOf))).toEqual(new Set([46]));
    const update = tree.root.find((n) => n.props?.testID === 'update-row' && n.type === View);
    expect(StyleSheet.flatten(update.props.style)).toMatchObject({
      minHeight: 46,
      paddingVertical: 12,
    });
    const elsewhere = await render(<SettingsRow icon="book" label="x" onPress={() => {}} />);
    expect(heightOf(elsewhere.root.findByType(SettingsRow))).toBe(54);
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

// 2026-12-25: the account hero, one low row: the name, and under it when the last backup was (green /
// amber) or that it failed (red). Information only, no button. Exact Arabic copy.
describe('Settings account hero', () => {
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
  const iconTone = (tree: ReactTestRenderer) =>
    tree.root
      .findAll((n) => String(n.props?.testID ?? '').startsWith('backup-note-icon-'))
      .map((n) => n.props.testID)[0];

  test('no Google account: the word Account, a grey cloud and how to link', async () => {
    const tree = await render(<SettingsScreen />);
    expect(texts(hero(tree))).toEqual(['الحساب', 'اربط حساب Google']);
    expect(iconTone(tree)).toBe('backup-note-icon-none');
    expect(hero(tree).props.accessibilityLabel).toBe('الحساب, اربط حساب Google');
  });

  test('linked: the name on one line, no email, and nothing backed up yet', async () => {
    await putState({ linkedName: 'زكي' });
    const tree = await render(<SettingsScreen />);
    expect(texts(hero(tree))).toEqual(['زكي', 'لسه ما اتعملتش نسخة']);
    expect(iconTone(tree)).toBe('backup-note-icon-none');
    expect(hero(tree).props.accessibilityLabel).toBe('الحساب, زكي, لسه ما اتعملتش نسخة');
    expect(hero(tree).findAllByType(Text)[0].props.numberOfLines).toBe(1);
  });

  test('a name typed without Google shows with the way to link', async () => {
    qc.setQueryData(['profile'], { displayName: ' منى ', currency: 'EGP' });
    const tree = await render(<SettingsScreen />);
    expect(texts(hero(tree))).toEqual(['منى', 'اربط حساب Google']);
  });

  test('the account has to sign in again: said in red, and the hero opens it', async () => {
    await AsyncStorage.setItem('nuqta.backup', JSON.stringify({ linked: true }));
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain('النسخ واقف. ادخل بحساب Google تاني');
    expect(iconTone(tree)).toBe('backup-note-icon-failed');
    await act(async () => hero(tree).props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/backup']]);
  });

  test('backed up today: green, with the time', async () => {
    const today = noon(0);
    await putState({ lastSuccessAt: today, lastAttemptAt: today });
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain(`آخر نسخة: النهارده، ${formatTime(today, 'ar')}`);
    expect(iconTone(tree)).toBe('backup-note-icon-ok');
  });

  test('nothing new since the last backup: green however old it is', async () => {
    const old = noon(4);
    await putState({ lastSuccessAt: old, lastAttemptAt: old });
    jest.spyOn(backupService, 'hasUnsavedChanges').mockResolvedValue(false);
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain('آخر نسخة: من 4 أيام');
    expect(iconTone(tree)).toBe('backup-note-icon-ok');
  });

  // Zaki, Dec 25. The tab stays mounted while people and transactions change on other screens.
  test('a change made elsewhere turns it amber on coming back, and a backup turns it green', async () => {
    const today = noon(0);
    await putState({ lastSuccessAt: today, lastAttemptAt: today });
    const unsaved = jest.spyOn(backupService, 'hasUnsavedChanges').mockResolvedValue(false);
    const tree = await render(<SettingsScreen />);
    expect(iconTone(tree)).toBe('backup-note-icon-ok');

    unsaved.mockResolvedValue(true);
    await act(async () => mockFocus.forEach((effect) => effect()));
    await tick();
    expect(iconTone(tree)).toBe('backup-note-icon-stale');

    // What every backup does when it ends (`refreshState`).
    unsaved.mockResolvedValue(false);
    await act(async () => {
      await qc.invalidateQueries({ queryKey: ['backup'] });
    });
    await tick();
    expect(iconTone(tree)).toBe('backup-note-icon-ok');
  });

  test('while the check is still running: green, never amber for a moment', async () => {
    const old = noon(4);
    await putState({ lastSuccessAt: old, lastAttemptAt: old });
    jest.spyOn(backupService, 'hasUnsavedChanges').mockReturnValue(new Promise(() => {}));
    const tree = await render(<SettingsScreen />);
    expect(iconTone(tree)).toBe('backup-note-icon-ok');
  });

  test('no نُقْطة wordmark in the row: it stays on the Account screen (Zaki, Dec 25)', async () => {
    const tree = await render(<SettingsScreen />);
    expect(tree.root.findAllByType(Wordmark)).toHaveLength(0);
  });

  // The Account screen has the retry of each (tests/integration/backup/backup-screen.test.tsx).
  test.each(['offline', 'permission', 'drive_full'])(
    'failed (%s): said in red with no button, and the hero opens the Account screen',
    async (lastError) => {
      await putState({ lastSuccessAt: ATTEMPT - 1000, lastAttemptAt: ATTEMPT, lastError });
      const backupNow = jest.spyOn(backupService, 'backupNow');
      const enable = jest.spyOn(backupService, 'enableDrive');
      const tree = await render(<SettingsScreen />);
      expect(texts(hero(tree))).toContain('النسخة ما اتحفظتش');
      expect(iconTone(tree)).toBe('backup-note-icon-failed');
      expect(hero(tree).findAllByType(Button)).toHaveLength(0);
      await act(async () => hero(tree).props.onPress());
      expect(mockPush.mock.calls).toEqual([['/(app)/backup']]);
      expect(backupNow).not.toHaveBeenCalled();
      expect(enable).not.toHaveBeenCalled();
    },
  );

  test('the person icon has the colour of the scheme, not black, on Android too', async () => {
    const tree = await render(<SettingsScreen />);
    const avatar = tree.root.findByType(FadedAvatar);
    // An icon inside an Svg takes this Svg's colour on Android, whatever its own is.
    expect(avatar.findAllByType(Svg)[0].props.color).toBe(
      avatar.findAllByType(Icon)[0].props.color,
    );
  });
});

// 2026-12-17: Delete account sits alone, in red, at the very bottom; it only opens a sheet,
// and the sheet's confirm must be held (HoldToConfirmButton has its own test).
describe('Settings danger zone', () => {
  const sheetTitle = () => i18n.t('settings:deleteAccount.title');

  test('the last thing is Delete account, red words with no card or icon, and it opens the confirmation, deleting nothing', async () => {
    const remove = jest.spyOn(backupService, 'deleteAccount');
    const tree = await render(<SettingsScreen />);
    const rows = texts(tree);
    expect(rows[rows.length - 1]).toBe(i18n.t('settings:rows.deleteAccount'));
    const link = pressableWith(tree, i18n.t('settings:rows.deleteAccount'));
    expect(link.findAllByType(Icon)).toHaveLength(0);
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
    // Nothing is linked, so the app can't delete a backup that may be on Drive: it says so.
    expect(texts(tree)).toContain(i18n.t('settings:deleteAccount.driveStays'));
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
    expect(texts(tree)).not.toContain(i18n.t('settings:deleteAccount.driveStays'));
    const hold = tree.root.find((n) => n.props?.testID === 'hold-to-confirm' && n.props.onPressIn);
    await act(async () =>
      hold.props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }),
    );
    await tick();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(true);
  });

  test('the linked account cannot be read: the sheet says a Drive backup stays, and deletes only here', async () => {
    await AsyncStorage.setItem('nuqta.backup', JSON.stringify({ linked: true, lastSuccessAt: 1 }));
    const remove = jest.spyOn(backupService, 'deleteAccount').mockResolvedValue(undefined);
    const tree = await render(<SettingsScreen />);
    await act(async () =>
      pressableWith(tree, i18n.t('settings:rows.deleteAccount')).props.onPress(),
    );
    await tick();
    expect(texts(tree)).toContain(i18n.t('settings:deleteAccount.driveStays'));
    const hold = tree.root.find((n) => n.props?.testID === 'hold-to-confirm' && n.props.onPressIn);
    await act(async () =>
      hold.props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }),
    );
    await tick();
    expect(remove).toHaveBeenCalledWith(false);
  });
});

describe('About screen', () => {
  const ar = jest.requireActual('@/i18n/locales/ar/settings.json').about;
  const en = jest.requireActual('@/i18n/locales/en/settings.json').about;
  const DOWNLOADS = 'https://github.com/bahaayoussof/Nuqta/releases/latest';
  const press = (tree: ReactTestRenderer, label: string) =>
    act(async () => pressableWith(tree, label).props.onPress());

  const longPressable = (tree: ReactTestRenderer) =>
    tree.root.find((n) => n.props?.testID === 'about-numbers' && n.props.onLongPress);

  test('(h) name, tagline, maker, the paragraphs, the credits, the two links, then the numbers', async () => {
    const tree = await render(<AboutScreen />);
    const all = texts(tree);
    const order = [
      'نُقْطَة',
      ar.tagline,
      ar.maker,
      ar.p1,
      ar.p2,
      'حقوق الأيقونات',
      'شرح التطبيق',
      'سياسة الخصوصية',
      `الإصدار: \u2066${APP_VERSION}\u2069`,
      `التحديث: \u2066${APP_VERSION}\u2069`,
    ];
    const at = order.map((line) => all.indexOf(line));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((x, y) => x - y));
    expect(all.filter((line) => line.includes(APP_VERSION))).toHaveLength(2);
    expect(all).not.toContain(CREDIT);
    // Plain faded words with no icons (Zaki, Dec 27), in the muted colour.
    const body = tree.root.find(
      (n) => n.type === View && n.props.children?.[2]?.props?.testID === 'about-numbers',
    );
    expect(body.findAllByType(Icon)).toHaveLength(0);
    expect(StyleSheet.flatten(longPressable(tree).props.style)).toMatchObject({
      minHeight: 44,
      marginTop: 8,
    });
    expect(ar.maker).toBe('عمله بهاء يوسف');
    expect(en.maker).toBe('Made by Bahaa Youssof');
  });

  test('(h2) a tap on the icon credits shows the exact line and the licence, and closes', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    const tree = await render(<AboutScreen />);
    const link = pressableWith(tree, ar.creditsHeading);
    expect(link.props.accessibilityRole).toBe('button');
    // 18 of text, 6 above and below, and the slop: more than 44 to press.
    const { paddingVertical } = StyleSheet.flatten(link.props.style);
    expect(18 + 2 * (Number(paddingVertical) + link.props.hitSlop)).toBeGreaterThanOrEqual(44);
    // Plain text (Zaki, Dec 25); only the licence's link inside the sheet is underlined.
    const line = (node: ReactTestInstance) =>
      StyleSheet.flatten(node.findByType(Text).props.style).textDecorationLine;
    expect(line(link)).toBeUndefined();
    await act(async () => link.props.onPress());
    expect(tree.root.findByType(BottomSheet).props.visible).toBe(true);
    expect(texts(tree)).toContain(CREDIT);
    const license = pressableWith(tree, ar.license);
    expect(license.props.accessibilityRole).toBe('link');
    expect(line(license)).toBe('underline');
    await act(async () => license.props.onPress());
    expect(open).toHaveBeenCalledWith('https://creativecommons.org/licenses/by/4.0/');
    await act(async () => tree.root.findByType(BottomSheet).props.onClose());
    expect(tree.root.findByType(BottomSheet).props.visible).toBe(false);
  });

  test('(h4) the tour link shows the tour again, on Home', async () => {
    await AsyncStorage.setItem('onboarding.homeTour.v1', '1');
    const tree = await render(<AboutScreen />);
    await press(tree, 'شرح التطبيق');
    expect(mockDismissTo.mock.calls).toEqual([['/(app)/(tabs)']]);
    expect(await AsyncStorage.getItem('onboarding.homeTour.v1')).toBeNull();
  });

  test('neither page leaves room under its last row beyond what covers the screen', async () => {
    const below = (tree: ReactTestRenderer) =>
      StyleSheet.flatten(tree.root.findByType(ScrollView).props.contentContainerStyle)
        .paddingBottom;
    // The tab bar alone: 12 above its 50 row, 18 under it on a phone with no bottom inset.
    expect(below(await render(<SettingsScreen />))).toBe(80);
    // No bar on About, and no inset in this test.
    expect(below(await render(<AboutScreen />))).toBe(0);
  });

  test('(h5) the privacy link opens the in-app policy screen, not the browser', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    open.mockClear();
    const tree = await render(<AboutScreen />);
    await press(tree, 'سياسة الخصوصية');
    expect(mockPush.mock.calls).toEqual([['/(app)/privacy']]);
    expect(open).not.toHaveBeenCalled();
  });

  test('(h3) a long press on the numbers copies them and says so; a failed copy says nothing', async () => {
    const copy = jest.spyOn(Clipboard, 'setStringAsync').mockRejectedValueOnce(new Error('no'));
    const tree = await render(<AboutScreen />);
    await act(async () => longPressable(tree).props.onLongPress());
    expect(texts(tree)).not.toContain(ar.otaCopied);
    copy.mockResolvedValue(true);
    // What a screen reader calls, with its own words for it.
    expect(longPressable(tree).props.accessibilityActions).toEqual([
      { name: 'longpress', label: 'نسخ رقم التحديث' },
    ]);
    await act(async () =>
      longPressable(tree).props.onAccessibilityAction({ nativeEvent: { actionName: 'longpress' } }),
    );
    expect(copy).toHaveBeenLastCalledWith(`Nuqta ${APP_VERSION} · OTA ${APP_VERSION}`);
    expect(texts(tree)).toContain(ar.otaCopied);
  });

  test('(k) three buttons: share the download page, open the site, write to us', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await render(<AboutScreen />);
    expect(tree.root.findAllByType(Button).map((b) => b.props.label)).toEqual([
      'شارك نُقْطَة',
      'الموقع',
      'راسلنا',
    ]);
    await press(tree, 'شارك نُقْطَة');
    expect(share).toHaveBeenCalledWith({ message: `${ar.shareMessage}\n${DOWNLOADS}` });
    await press(tree, 'الموقع');
    expect(open).toHaveBeenCalledWith('https://bahaa.qzz.io');
    await press(tree, 'راسلنا');
    expect(mockPush).toHaveBeenCalledWith('/(app)/support');
  });

  test('(k2) no app to share with or to open the site in: nothing happens', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('no share'));
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    const tree = await render(<AboutScreen />);
    const before = texts(tree);
    await press(tree, 'شارك نُقْطَة');
    await press(tree, 'الموقع');
    expect(texts(tree)).toEqual(before);
  });

  test('(k3) English: its own words, and the shared line with the same address', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await act(async () => void (await i18n.changeLanguage('en')));
    try {
      const tree = await render(<AboutScreen />);
      expect(texts(tree)).toEqual(expect.arrayContaining([en.tagline, en.maker, en.p1, en.p2]));
      await press(tree, 'Share Nuqta');
      expect(share).toHaveBeenCalledWith({ message: `${en.shareMessage}\n${DOWNLOADS}` });
    } finally {
      await act(async () => void (await i18n.changeLanguage('ar')));
    }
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
    expect(ar.credit).toBe(CREDIT);
    expect(en.credit).toBe(CREDIT);
    expect(i18n.t('settings:rows.about', { lng: 'en' })).toBe('About Nuqta');
  });
});
