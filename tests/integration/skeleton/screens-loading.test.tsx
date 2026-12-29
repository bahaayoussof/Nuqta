// Skeleton loading in place of the spinner (Zaki's drawings, Dec 29): Home, the three lists and a
// person's page. Fixed words stay; only the data is bones.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as ReactNative from 'react-native';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(app)/(tabs)/index';
import OccasionsScreen from '@/app/(app)/(tabs)/occasions';
import PersonsScreen from '@/app/(app)/(tabs)/persons';
import TransactionsScreen from '@/app/(app)/(tabs)/transactions';
import PersonDetailsScreen from '@/app/(app)/person/[id]/index';
import { SKELETON_DELAY_MS } from '@/hooks/useSkeleton';
import * as dashboardModule from '@/features/home/useDashboard';
import * as occasionsModule from '@/features/occasions/useOccasions';
import * as personsModule from '@/features/persons/usePersons';
import * as profileModule from '@/features/profile/useProfile';
import * as transactionsModule from '@/features/transactions/useTransactions';
import i18n from '@/i18n';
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
  jest.spyOn(profileModule, 'useProfile').mockReturnValue({ profile: { currency: 'EGP' } } as never);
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
      expect(bones().every((bone) => bone.opacity === 0)).toBe(true);
      wait(SKELETON_DELAY_MS);
      expect(bones().every((bone) => bone.opacity === 1)).toBe(true);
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
  wait(SKELETON_DELAY_MS);
  expect(groups().length).toBeGreaterThan(0);
  wait(3000);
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
