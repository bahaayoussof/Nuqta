// Skeleton loading in place of the spinner (Zaki's drawings, Dec 29): Home, the three lists, a
// person's page and an occasion's. Fixed words stay; only the data is bones.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as ReactNative from 'react-native';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(app)/(tabs)/index';
import OccasionsScreen from '@/app/(app)/(tabs)/occasions';
import OccasionDetailsScreen from '@/app/(app)/occasion/[id]/index';
import PersonsScreen from '@/app/(app)/(tabs)/persons';
import TransactionsScreen from '@/app/(app)/(tabs)/transactions';
import PersonDetailsScreen from '@/app/(app)/person/[id]/index';
import { SKELETON_TEST_MS } from '@/hooks/useSkeleton';
import * as dashboardModule from '@/features/home/useDashboard';
import * as occasionsModule from '@/features/occasions/useOccasions';
import * as personsModule from '@/features/persons/usePersons';
import * as profileModule from '@/features/profile/useProfile';
import * as transactionsModule from '@/features/transactions/useTransactions';
import i18n from '@/i18n';
import { StoreStatusView } from '@/features/startup/StoreStatusView';
import * as deviceState from '@/services/backup/deviceState';
import { skeletonBone } from '@/theme/tokens';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'p1' }),
  useFocusEffect: () => {},
  usePathname: () => '/',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer | undefined;
let qc: QueryClient;

const still = { retry: jest.fn(), fetchNextPage: jest.fn(), hasMore: false };
const page = { loading: true, error: null, total: 0, isFetchingNextPage: false, ...still };

beforeEach(() => {
  jest.useFakeTimers();
  jest
    .spyOn(profileModule, 'useProfile')
    .mockReturnValue({ profile: { currency: 'EGP' } } as never);
  jest.spyOn(dashboardModule, 'useDashboard').mockReturnValue({
    loading: true,
    error: null,
    retry: jest.fn(),
    owedToMe: 0n,
    iOwe: 0n,
    net: 0n,
    recent: [],
  } as never);
  jest.spyOn(personsModule, 'usePersonsPage').mockReturnValue({
    ...page,
    persons: [],
    counts: { all: 0, positive: 0, negative: 0, settled: 0 },
  } as never);
  jest.spyOn(personsModule, 'usePerson').mockReturnValue({
    person: undefined,
    transactions: [],
    summary: null,
    fetchMore: jest.fn(),
    transactionsFailed: false,
    retryTransactions: jest.fn(),
    loading: true,
    error: null,
    retry: jest.fn(),
  } as never);
  jest.spyOn(occasionsModule, 'useOccasion').mockReturnValue({
    occasion: undefined,
    transactions: [],
    summary: null,
    fetchMore: jest.fn(),
    transactionsFailed: false,
    retryTransactions: jest.fn(),
    loading: true,
    error: null,
    retry: jest.fn(),
  } as never);
  jest.spyOn(transactionsModule, 'useTransactionsPage').mockReturnValue({
    ...page,
    transactions: [],
    counts: { all: 0, RECEIVED: 0, PAID: 0 },
  } as never);
  jest.spyOn(occasionsModule, 'useOccasionsPage').mockReturnValue({
    ...page,
    featured: null,
    occasions: [],
    totalAll: 0,
  } as never);
});

afterEach(async () => {
  act(() => tree?.unmount());
  tree = undefined;
  qc.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
  delete process.env.EXPO_PUBLIC_TEST_SKELETON;
  await act(async () => void (await i18n.changeLanguage('ar')));
});

function open(screen: React.ReactElement) {
  qc = new QueryClient();
  act(() => {
    tree = create(<QueryClientProvider client={qc}>{screen}</QueryClientProvider>);
  });
  return tree!;
}
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const words = () => tree!.root.findAllByType(Text).map((n) => n.props.children);
const hostViews = (testID: string) =>
  tree!.root.findAllByType(View).filter((n) => n.props.testID === testID);
const bones = () => hostViews('bone').map((n) => StyleSheet.flatten(n.props.style));
const groups = () => hostViews('skeleton');

const screens = [
  ['Home', <HomeScreen key="h" />, ['home:recent.title', 'home:hero.owedToMe', 'home:hero.iOwe']],
  ['People', <PersonsScreen key="p" />, ['persons:title']],
  ['Transactions', <TransactionsScreen key="t" />, ['transactions:title']],
  ['Occasions', <OccasionsScreen key="o" />, ['occasions:title', 'occasions:list.heading']],
  ['Person', <PersonDetailsScreen key="d" />, ['home:hero.owedToMe', 'home:hero.iOwe']],
  [
    'Occasion',
    <OccasionDetailsScreen key="od" />,
    ['occasions:details.totalLabel', 'occasions:history.title'],
  ],
] as const;

describe.each(['ar', 'en'])('%s', (language) => {
  test.each(screens)(
    '%s: bones, not a spinner, and only after a moment',
    async (_, screen, keys) => {
      await act(async () => void (await i18n.changeLanguage(language)));
      open(screen);
      expect(tree!.root.findAllByType(ActivityIndicator)).toHaveLength(0);
      expect(words()).toEqual(expect.arrayContaining(keys.map((key) => i18n.t(key))));
      expect(groups().length).toBeGreaterThan(0);
      expect(bones().length).toBeGreaterThan(0);
      expect(groups()[0].props.accessibilityLabel).toBe(i18n.t('common:loading'));
    },
  );
});

test.each(['light', 'dark'] as const)('%s: the bones take the theme’s grey', (scheme) => {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
  open(<PersonsScreen />);
  expect(new Set(bones().map((bone) => bone.backgroundColor))).toEqual(
    new Set([skeletonBone[scheme]]),
  );
});

test('Home while loading: no خالص and no amounts', () => {
  open(<HomeScreen />);
  expect(words()).not.toContain(i18n.t('home:hero.settledSubtitle'));
  expect(words()).not.toContain('0');
  expect(words()).not.toContain('0.00');
});

// Android measures Tajawal a few px short: sized to its own text, «أهلاً بيك» broke in two.
test('Home while loading: the greeting and its comma are fixed, the name’s bone is there at once', async () => {
  const nameBones = () => bones().filter((bone) => bone.position === 'absolute');
  const comma = { ar: 'أهلاً بيك،', en: 'Welcome,' };
  for (const [language, expected] of Object.entries(comma)) {
    await act(async () => void (await i18n.changeLanguage(language)));
    open(<HomeScreen />);
    const greeting = () =>
      tree!.root.findAllByType(Text).find((n) => n.props.children === expected)!;
    expect(StyleSheet.flatten(greeting().props.style).flex).toBe(1);
    expect(greeting().props.numberOfLines).toBe(1);
    // Before the words are measured: an estimate, not nothing.
    // In the middle of a box the avatar's height, as the words are: no percentages.
    expect(nameBones()).toEqual([expect.objectContaining({ width: 90, height: 16, top: 18 })]);
    const box = hostViews('home-header-row')[0]!.findAllByType(View);
    expect(
      box.map((n) => StyleSheet.flatten(n.props.style)).filter((s) => s?.height === 52 && s.flex),
    ).not.toHaveLength(0);
    act(() => greeting().props.onTextLayout({ nativeEvent: { lines: [{ width: 72 }] } }));
    expect(nameBones()).toEqual([expect.objectContaining({ start: 77 })]);
    act(() => tree!.unmount());
    // The next header that mounts (the store's screen hands over to Home) starts in place.
    open(<HomeScreen />);
    expect(nameBones()).toEqual([expect.objectContaining({ start: 77 })]);
    act(() => tree!.unmount());
  }
});

test('the header stays as bones until the name is read, though the data already is', () => {
  jest.spyOn(dashboardModule, 'useDashboard').mockReturnValue({
    loading: false,
    error: null,
    retry: jest.fn(),
    owedToMe: 0n,
    iOwe: 0n,
    net: 0n,
    recent: [],
  } as never);
  jest
    .spyOn(profileModule, 'useProfile')
    .mockReturnValue({ profile: { currency: 'EGP' }, loading: true } as never);
  open(<HomeScreen />);
  expect(words()).toContain('أهلاً بيك،');
  expect(words()).not.toContain(i18n.t('home:greeting.plain'));
});

const shines = () =>
  tree!.root.findAll(
    (n) => (n.type as unknown) === Animated.View && n.props.testID === 'bone-shine',
  );
/** The test preset's measuring never answers: give the bones a place on the screen. */
const layOutBones = () => {
  // The preset gives every view the same methods.
  const native = hostViews('bone')[0]!.instance as { measureInWindow: jest.Mock };
  native.measureInWindow.mockImplementation((found: (x: number, y: number) => void) =>
    found(40, 100),
  );
  act(() => hostViews('bone').forEach((bone) => bone.props.onLayout()));
  native.measureInWindow.mockReset();
};

test('a light sweeps every bone', async () => {
  open(<PersonsScreen />);
  await act(async () => {});
  layOutBones();
  expect(bones().length).toBeGreaterThan(0);
  expect(shines()).toHaveLength(bones().length);
});

test('no light when the phone’s “remove animations” setting is on', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  open(<PersonsScreen />);
  await act(async () => {});
  layOutBones();
  expect(bones().length).toBeGreaterThan(0);
  expect(shines()).toHaveLength(0);
});

// One loading look from the start (Zaki, Dec 29): no spinner and "preparing" before the skeleton.
describe('while the store opens', () => {
  const show = async (started: boolean) => {
    jest.spyOn(deviceState, 'isStarted').mockResolvedValue(started);
    open(<StoreStatusView state="opening" onRetry={jest.fn()} />);
    await act(async () => {});
  };

  test('past the start screen: Home’s skeleton with the tab bar, the same bones as Home', async () => {
    await show(true);
    expect(tree!.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(words()).toEqual(
      expect.arrayContaining([i18n.t('home:recent.title'), i18n.t('common:nav.home')]),
    );
    const opening = bones().length;
    act(() => tree!.unmount());
    open(<HomeScreen />);
    expect(bones()).toHaveLength(opening);
  });

  test('a first run: nothing but the background before the start screen', async () => {
    await show(false);
    expect(words()).toEqual([]);
    expect(groups()).toHaveLength(0);
    expect(tree!.root.findAllByType(ActivityIndicator)).toHaveLength(0);
  });
});

test('the debug flag holds the skeleton for three seconds over data already read', () => {
  process.env.EXPO_PUBLIC_TEST_SKELETON = '1';
  jest.spyOn(occasionsModule, 'useOccasionsPage').mockReturnValue({
    ...page,
    loading: false,
    featured: null,
    occasions: [],
    totalAll: 0,
  } as never);
  open(<OccasionsScreen />);
  expect(groups().length).toBeGreaterThan(0);
  wait(SKELETON_TEST_MS);
  expect(groups()).toHaveLength(0);
  expect(words()).toContain(i18n.t('occasions:empty.title'));
});

test('without the flag, data already read shows at once', () => {
  jest.spyOn(occasionsModule, 'useOccasionsPage').mockReturnValue({
    ...page,
    loading: false,
    featured: null,
    occasions: [],
    totalAll: 0,
  } as never);
  open(<OccasionsScreen />);
  expect(groups()).toHaveLength(0);
});
