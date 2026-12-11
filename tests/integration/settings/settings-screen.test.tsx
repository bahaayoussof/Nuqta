// 010 Settings + About screens (contracts/settings-ui.md §1–§4, §6): row order, nothing that the
// spec drops, navigation, the read-only version, the appearance control (live + saved), and the
// About credit line exactly as 009 FR-014 wrote it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Appearance, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import AboutScreen from '@/app/(app)/about';
import SettingsScreen from '@/app/(app)/(tabs)/settings';
import { colorsLight } from '@/design-system/tokens';
import * as useSyncStatusModule from '@/features/sync/useSyncStatus';
import * as accountStoreModule from '@/services/local/accountStore';
import i18n from '@/i18n';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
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
  // 011: Settings loads the language choice; Jest's "phone" is en-US, so pin Arabic.
  await AsyncStorage.setItem('nuqta.language', 'ar');
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  mockPush.mockClear();
  mockBack.mockClear();
  setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  jest.spyOn(useSyncStatusModule, 'useSyncStatus').mockReturnValue({ state: 'synced', n: 0 });
});

afterEach(async () => {
  // Unmount so screen timers (toast, sync confirmation) never outlive the test.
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
    .find((n) => n.props?.accessibilityRole === 'radiogroup' && n.props.accessibilityLabel === group)
    .find((n) => n.props?.accessibilityRole === 'radio' && hasText(n, label));

describe('Settings screen', () => {
  test('(a) every row in order, labels only over 2+ rows; synced on open → no sync row', async () => {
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
      k('sections.data'),
      k('rows.backup'),
      k('rows.restore'),
      k('rows.export'),
      k('sections.privacy'),
      k('rows.privacy'),
      k('rows.deleteAccount'),
      k('sections.about'),
      k('rows.about'),
      k('rows.support'),
    ];
    expect(texts(tree).filter((s) => expected.includes(s))).toEqual(expected);
    expect(texts(tree)).not.toContain('كل تعديلاتك متزامنة');
    expect(texts(tree)).not.toContain('لسه هيتعمل');
  });

  // 012 T019 (FR-010): "saved data from another account" moved here from the Account screen.
  test('(a2) saved data from another account: under the sync status, above the account row', async () => {
    const title = i18n.t('sync:otherData.title');
    let tree = await render(<SettingsScreen />);
    expect(texts(tree)).not.toContain(title);
    await act(async () => tree.unmount());

    jest
      .spyOn(accountStoreModule, 'listInactiveStores')
      .mockResolvedValue([{ userId: 'other-user', inactiveSince: Date.UTC(2026, 11, 1) }]);
    tree = await render(<SettingsScreen />);
    await tick();
    const all = texts(tree);
    expect(all).toContain(title);
    expect(all.indexOf(title)).toBeLessThan(all.indexOf(i18n.t('settings:rows.account')));
  });

  // 011: Language is a working control now (tests/integration/settings/language-switch.test.tsx).
  test.each(['استعادة البيانات', 'تصدير البيانات', 'سياسة الخصوصية', 'الدعم والمساعدة'])(
    '(b) %s: coming-soon toast, navigates nowhere',
    async (label) => {
      const tree = await render(<SettingsScreen />);
      await act(async () => pressableWith(tree, label).props.onPress());
      expect(texts(tree)).toContain('لسه هيتعمل');
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockBack).not.toHaveBeenCalled();
    },
  );

  test('(b) backup toggle: coming-soon toast, stays off, navigates nowhere', async () => {
    const tree = await render(<SettingsScreen />);
    const toggle = () =>
      tree.root.find(
        (n) =>
          typeof n.props?.onValueChange === 'function' &&
          n.props.accessibilityLabel === 'النسخ الاحتياطي',
      );
    expect(toggle().props.value).toBe(false);
    await act(async () => toggle().props.onValueChange(true));
    expect(texts(tree)).toContain('لسه هيتعمل');
    expect(toggle().props.value).toBe(false);
    expect(mockPush).not.toHaveBeenCalled();
  });

  test('(b) delete account: red row opens the Account screen confirmation, navigates nowhere', async () => {
    const tree = await render(<SettingsScreen />);
    const confirmTitle = i18n.t('auth:account.delete.confirmTitle');
    const dialog = () =>
      tree.root.find((n) => n.props?.title === confirmTitle && 'visible' in n.props);
    expect(dialog().props.visible).toBe(false);
    const row = pressableWith(tree, 'حذف الحساب');
    const label = row.findAllByType(Text).find((n) => n.props.children === 'حذف الحساب');
    expect(label?.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ color: colorsLight.destructive })]),
    );
    await act(async () => row.props.onPress());
    expect(dialog().props.visible).toBe(true);
    expect(texts(tree)).not.toContain('لسه هيتعمل');
    expect(mockPush).not.toHaveBeenCalled();
  });

  test('(c) Account row opens Account; the header has no screen icon and no account button', async () => {
    const tree = await render(<SettingsScreen />);
    expect(tree.root.findAll((n) => n.props?.name === 'settings')).toHaveLength(0);
    expect(
      tree.root.findAll((n) => n.props?.accessibilityLabel === i18n.t('home:header.account')),
    ).toHaveLength(0);
    await act(async () => pressableWith(tree, i18n.t('settings:rows.account')).props.onPress());
    expect(mockPush.mock.calls).toEqual([['/(app)/account']]);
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
