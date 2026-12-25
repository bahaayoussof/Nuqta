// 010 Settings + About screens (contracts/settings-ui.md §1–§4, §6): row order, nothing that the
// spec drops, navigation, the read-only version, the appearance control (live + saved), and the
// About credit line exactly as 009 FR-014 wrote it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Appearance, Linking, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import AboutScreen from '@/app/(app)/about';
import SettingsScreen from '@/app/(app)/(tabs)/settings';
import { Button } from '@/components/Button';
import { SettingsRow } from '@/components/SettingsRow';
import { SectionTour } from '@/features/onboarding/SectionTour';
import i18n from '@/i18n';
import { formatTime } from '@/lib/dates';
import * as backupService from '@/services/backup/backupService';
import { resetSecureStoreMock } from '../../mocks/secureStore';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockNavigate = jest.fn();
/** Focus effects of the screen and its tour, to run as when the tab comes into view again. */
const mockFocus = new Set<() => void>();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, navigate: mockNavigate }),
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
  mockNavigate.mockClear();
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
  tree.root.find((n) => n.props?.testID === 'settings-hero' && n.props.accessible === false);
const heroAccount = (tree: ReactTestRenderer) =>
  tree.root.find(
    (n) => n.props?.testID === 'settings-hero-account' && n.props.onAccessibilityAction,
  );

describe('Settings screen', () => {
  test('(a) every row in order, with no headings', async () => {
    const tree = await render(<SettingsScreen />);
    // Labels via i18n so a copy change does not break the order check.
    const k = (key: string) => i18n.t(`settings:${key}`);
    expect(texts(tree)).toEqual([
      i18n.t('common:nav.settings'),
      k('rows.account'),
      i18n.t('backup:screen.link'),
      k('rows.appearance'),
      k('appearance.system'),
      k('appearance.light'),
      k('appearance.dark'),
      k('rows.language'),
      k('language.ar'),
      k('language.en'),
      k('rows.import'),
      k('rows.about'),
      k('rows.homeTour'),
      k('rows.support'),
      k('rows.privacy'),
      k('rows.deleteAccount'),
    ]);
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

  test('(b) the hero opens the Google account and backup screen, by touch and by screen reader', async () => {
    const tree = await render(<SettingsScreen />);
    await act(async () => hero(tree).props.onPress());
    await act(async () =>
      heroAccount(tree).props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }),
    );
    expect(mockPush.mock.calls).toEqual([['/(app)/backup'], ['/(app)/backup']]);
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

  test('(d) the app tour starts again on Home', async () => {
    await AsyncStorage.setItem('onboarding.homeTour.v1', '1');
    await AsyncStorage.setItem('onboarding.settingsTour.v1', '1');
    const tree = await render(<SettingsScreen />);
    await act(async () => pressableWith(tree, i18n.t('settings:rows.homeTour')).props.onPress());
    expect(mockNavigate.mock.calls).toEqual([['/(app)/(tabs)']]);
    expect(await AsyncStorage.getItem('onboarding.homeTour.v1')).toBeNull();
    expect(await AsyncStorage.getItem('onboarding.settingsTour.v1')).toBeNull();
  });

  test('(d) the rows are 50 high, so that the screen shows whole; the same row elsewhere keeps its 54', async () => {
    const tree = await render(<SettingsScreen />);
    const rows = tree.root.findAllByType(SettingsRow);
    expect(rows).toHaveLength(6);
    const heightOf = (row: ReactTestInstance) => {
      const [box] = row.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole);
      const { padding, paddingVertical } = StyleSheet.flatten(box.props.style);
      return 22 + 2 * (paddingVertical ?? padding);
    };
    expect(new Set(rows.map(heightOf))).toEqual(new Set([50]));
    const elsewhere = await render(<SettingsRow icon="book" label="x" onPress={() => {}} />);
    expect(heightOf(elsewhere.root.findByType(SettingsRow))).toBe(54);
  });

  test('(d) the tour points at the appearance row, then at the replay row', async () => {
    const tree = await render(<SettingsScreen />);
    const { steps } = tree.root.findByType(SectionTour).props;
    const inside = (ref: { current: unknown }, label: string) =>
      tree.root
        .findAll((n) => typeof n.type !== 'string' && n.instance === ref.current && n.instance)
        .some((n) => hasText(n, label));
    expect(steps).toHaveLength(2);
    expect(inside(steps[0].target, i18n.t('settings:rows.appearance'))).toBe(true);
    expect(inside(steps[1].target, i18n.t('settings:rows.homeTour'))).toBe(true);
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

// 2026-12-25: the account hero, and in its strip when the last backup was (green / amber) or that it
// failed (red, with "Try again"). Exact Arabic copy.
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
  const noteOf = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => n.props?.testID === 'backup-note' && n.props.accessibilityRole);
  const retryButton = (tree: ReactTestRenderer) =>
    tree.root.findAll(
      (n) => n.type === Button && n.props.accessibilityLabel === i18n.t('backup:note.retryA11y'),
    );
  const iconTone = (tree: ReactTestRenderer) =>
    tree.root
      .findAll((n) => String(n.props?.testID ?? '').startsWith('backup-note-icon-'))
      .map((n) => n.props.testID)[0];

  test('no Google account: the word Account, a grey cloud and how to link', async () => {
    const tree = await render(<SettingsScreen />);
    expect(texts(hero(tree))).toEqual(['الحساب', 'اربط حساب Google']);
    expect(iconTone(tree)).toBe('backup-note-icon-none');
    expect(heroAccount(tree).props.accessibilityLabel).toBe('الحساب');
    expect(retryButton(tree)).toHaveLength(0);
  });

  test('linked: the name, the email on one line, and nothing backed up yet', async () => {
    await putState({ linkedName: 'زكي' });
    const tree = await render(<SettingsScreen />);
    expect(texts(hero(tree))).toEqual(['زكي', '\u2066me@example.com\u2069', 'لسه ما اتعملتش نسخة']);
    expect(iconTone(tree)).toBe('backup-note-icon-none');
    expect(heroAccount(tree).props.accessibilityLabel).toBe('الحساب, زكي, me@example.com');
  });

  test('a name typed without Google shows with the way to link', async () => {
    qc.setQueryData(['profile'], { displayName: ' منى ', currency: 'EGP' });
    const tree = await render(<SettingsScreen />);
    expect(texts(hero(tree))).toEqual(['منى', 'اربط حساب Google']);
  });

  test('the account has to sign in again: said in red with no button, and the hero opens it', async () => {
    await AsyncStorage.setItem('nuqta.backup', JSON.stringify({ linked: true }));
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain('النسخ واقف. ادخل بحساب Google تاني');
    expect(iconTone(tree)).toBe('backup-note-icon-failed');
    expect(retryButton(tree)).toHaveLength(0);
    await act(async () => hero(tree).props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/backup']]);
  });

  test('backed up today: green, with the time, and no button', async () => {
    const today = noon(0);
    await putState({ lastSuccessAt: today, lastAttemptAt: today });
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain(`آخر نسخة: النهارده، ${formatTime(today, 'ar')}`);
    expect(iconTone(tree)).toBe('backup-note-icon-ok');
    expect(noteOf(tree)[0].props.accessibilityRole).toBe('text');
    expect(retryButton(tree)).toHaveLength(0);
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

  test('failed: red, and Try again backs up again', async () => {
    await putState({ lastSuccessAt: ATTEMPT - 1000, lastAttemptAt: ATTEMPT, lastError: 'offline' });
    const backupNow = jest
      .spyOn(backupService, 'backupNow')
      .mockResolvedValue({ kind: 'backed_up' } as never);
    const tree = await render(<SettingsScreen />);
    expect(texts(tree)).toContain('النسخة ما اتحفظتش');
    expect(iconTone(tree)).toBe('backup-note-icon-failed');
    expect(retryButton(tree)[0].props.label).toBe('حاول تاني');
    await act(async () => retryButton(tree)[0].props.onPress());
    await tick();
    expect(backupNow).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  test('the button is at the end of the strip, across from the cloud', async () => {
    await putState({ lastSuccessAt: ATTEMPT - 1000, lastAttemptAt: ATTEMPT, lastError: 'offline' });
    const tree = await render(<SettingsScreen />);
    const strip = retryButton(tree)[0].parent!;
    expect(StyleSheet.flatten(strip.props.style).justifyContent).toBe('space-between');
    expect(strip.findAll((n) => n === noteOf(tree)[0] || n.type === Button)[1].type).toBe(Button);
  });

  test('permission missing: the hero and the retry open Google’s consent, never the screen', async () => {
    await putState({ lastError: 'permission' });
    const enable = jest
      .spyOn(backupService, 'enableDrive')
      .mockResolvedValue({ kind: 'backed_up' } as never);
    const tree = await render(<SettingsScreen />);
    expect(iconTone(tree)).toBe('backup-note-icon-failed');
    await act(async () => hero(tree).props.onPress());
    await tick();
    expect(enable).toHaveBeenCalledTimes(1);
    await act(async () => retryButton(tree)[0].props.onPress());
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
      rows.indexOf(i18n.t('settings:rows.privacy')),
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

  test('(h3) the app version, x.y.z only, sits under the credit, then the update it runs', async () => {
    const all = texts(await render(<AboutScreen />));
    const version = all[all.length - 2];
    expect(version).toBe(i18n.t('settings:about.version', { version: APP_VERSION }));
    expect(version).toContain(APP_VERSION);
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(all[all.length - 1]).toBe(i18n.t('settings:about.updateNone'));
    expect(all.indexOf(CREDIT)).toBe(all.length - 3);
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
