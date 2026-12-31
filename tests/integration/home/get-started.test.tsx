// Home before and just after the first transaction (Zaki, Dec 29): the two first steps once the
// tour is over, then the "Link account" line above the recent transactions while unlinked.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AccessibilityInfo, Animated, Dimensions, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(app)/(tabs)/index';
import { LINKED_MS } from '@/features/backup/LinkAccountCard';
import { LINK_STRIP_KEY, LINK_STRIP_RETURN_MS } from '@/features/backup/useLinkStripClose';
import * as dashboardModule from '@/features/home/useDashboard';
import * as tourModule from '@/features/onboarding/SectionTour';
import i18n from '@/i18n';
import { BackupError } from '@/services/backup/errors';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), navigate: jest.fn() }),
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(effect, [effect]),
  usePathname: () => '/',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/features/onboarding/HomeTour', () => ({ HomeTour: () => null }));
jest.mock('@/features/updates/UpdateSheet', () => ({
  UpdateSheet: () => null,
  useHomeBusy: () => false,
}));
jest.mock('@/features/backup/BackupWarning', () => ({ BackupWarning: () => null }));

let mockEmail: string | null = null;
const mockLink = jest.fn();
jest.mock('@/services/backup/backupService', () => ({
  ...jest.requireActual('@/services/backup/backupService'),
  getBackupState: async () => ({ linkedEmail: mockEmail, lastError: null }),
  linkedAccount: async () => null,
  linkDrive: () => mockLink(),
}));
let mockPeople = 0;
jest.mock('@/services/persons/personsRepository', () => ({
  ...jest.requireActual('@/services/persons/personsRepository'),
  countPersonsByStatus: async () => ({ all: mockPeople, positive: 0, negative: 0, settled: 0 }),
}));
jest.mock('@/features/profile/useProfile', () => ({
  profileKey: ['profile'],
  useProfile: () => ({ profile: { displayName: 'Zaki', currency: 'EGP' } }),
}));

const TX = {
  id: 't1',
  personName: 'أحمد',
  amountMinor: 50000n,
  direction: 'gave',
  date: '2026-12-29',
};
let tree: ReactTestRenderer | null = null;

const wait = (ms = 0) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const flush = async () => {
  for (let i = 0; i < 6; i++) await wait();
};

function dashboard(recent: unknown[]) {
  jest.spyOn(dashboardModule, 'useDashboard').mockReturnValue({
    loading: false,
    error: null,
    retry: jest.fn(),
    owedToMe: 0n,
    iOwe: 0n,
    net: 0n,
    recent,
  } as never);
}
const tour = (done: boolean) =>
  jest.spyOn(tourModule, 'useTourDone').mockReturnValue({ data: done } as never);

async function show() {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <HomeScreen />
      </QueryClientProvider>,
    );
  });
  await flush();
}

const plain = (c: unknown): string =>
  Array.isArray(c) ? c.map(plain).join('') : typeof c === 'string' ? c : '';
const texts = () => tree!.root.findAllByType(Text).map((n) => plain(n.props.children));
const linkCard = () => tree!.root.findAll((n) => n.props.testID === 'link-account')[0];
const tapCard = async () => {
  await act(async () => linkCard().props.onPress());
  await flush();
};
/** A step's button and whether it can be seen and pressed. */
const step = (label: string) => {
  const button = tree!.root.findAll(
    (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function',
  )[0];
  let node = button.parent;
  while (node && node.props.accessibilityElementsHidden === undefined) node = node.parent;
  return {
    press: () => act(() => button.props.onPress()),
    hidden: node!.props.accessibilityElementsHidden,
  };
};

beforeEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  mockEmail = null;
  mockPeople = 0;
  mockLink.mockReset();
  mockPush.mockClear();
  await AsyncStorage.clear();
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

// The tour is drawn over Home: what is behind it is what stays when it ends.
test('tour not over: the two steps are there behind it, not an empty list', async () => {
  tour(false);
  dashboard([]);
  await show();
  expect(texts()).toContain('خطوات البداية');
  expect(texts()).not.toContain(i18n.t('home:recent.title'));
});

test('no transactions: two steps, the person first', async () => {
  tour(true);
  dashboard([]);
  await show();
  expect(texts()).toContain('خطوات البداية');
  expect(texts()).toContain('0 من 2');
  expect(texts()).not.toContain(i18n.t('home:recent.title'));
  expect(linkCard()).toBeUndefined();
  expect(step('سجّل').hidden).toBe(true);
  expect(step('ضيف').hidden).toBe(false);
  step('ضيف').press();
  expect(mockPush).toHaveBeenCalledWith('/person/new');
});

test('a person added: the transaction is the step now', async () => {
  mockPeople = 1;
  tour(true);
  dashboard([]);
  await show();
  expect(texts()).toContain('1 من 2');
  expect(step('ضيف').hidden).toBe(true);
  expect(step('سجّل').hidden).toBe(false);
  step('سجّل').press();
  // The form opens once its reads land (`useOpenScreen`).
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 150)));
  expect(mockPush).toHaveBeenCalledWith('/transaction/new');
});

/** How visible each step's dot is: the fade of the layer its ring is on. */
const dots = () =>
  tree!.root
    .findAll((n) => n.props.testID === 'get-started-dot' && typeof n.type === 'string')
    .map((dot) => {
      let node = dot.parent!;
      // The layer is the 22 dp box; the dot itself is smaller.
      while (StyleSheet.flatten(node.props.style)?.width !== 22) node = node.parent!;
      return StyleSheet.flatten(node.props.style).opacity;
    });

test.each([
  [0, [1, 0]],
  [1, [0, 1]],
])('%i person: the green dot shows in the current step’s ring alone', async (people, seen) => {
  mockPeople = people;
  tour(true);
  dashboard([]);
  await show();
  expect(dots()).toEqual(seen);
});

test.each([
  [false, 1],
  [true, 0],
])('"remove animations" %s: the dot breathes %i time', async (reduce, loops) => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
  const loop = jest.spyOn(Animated, 'loop');
  tour(true);
  dashboard([]);
  await show();
  expect(loop).toHaveBeenCalledTimes(loops);
});

test('a notebook with transactions: no steps; the card only while unlinked', async () => {
  tour(true);
  dashboard([TX]);
  await show();
  expect(texts()).not.toContain('خطوات البداية');
  expect(texts()).toContain('اربط دفترك بحسابك');
  expect(texts()).toContain('تسجيل');
  expect(texts().indexOf('تسجيل')).toBeLessThan(texts().indexOf(i18n.t('home:recent.title')));

  await act(async () => tree?.unmount());
  mockEmail = 'me@example.com';
  await show();
  expect(linkCard()).toBeUndefined();
});

// The values as they were before they moved into the theme (Zaki, Dec 31).
test.each([
  ['ar', 13 * 0.084],
  ['en', 0],
])('the link line’s words come down onto the × (%s)', async (language, perScale) => {
  await act(async () => void (await i18n.changeLanguage(language)));
  tour(true);
  dashboard([TX]);
  await show();
  const action = tree!.root
    .findAllByType(Text)
    .find((n) => plain(n.props.children) === i18n.t('home:linkAccount.action'))!;
  const { transform } = StyleSheet.flatten(action.props.style);
  const [move] = transform as { translateY: number }[];
  expect(move.translateY).toBeCloseTo(perScale * Dimensions.get('window').fontScale);
});

test('two quick taps link once; a cancelled Google screen leaves the card', async () => {
  mockLink.mockRejectedValue(new BackupError('cancelled'));
  tour(true);
  dashboard([TX]);
  await show();
  const { onPress } = linkCard().props;
  await act(async () => {
    onPress();
    onPress();
  });
  await flush();
  expect(mockLink).toHaveBeenCalledTimes(1);
  expect(texts()).toContain('اربط دفترك بحسابك');
  await tapCard();
  expect(mockLink).toHaveBeenCalledTimes(2);
});

test('a failed link says why on the card', async () => {
  mockLink.mockRejectedValue(new BackupError('offline'));
  tour(true);
  dashboard([TX]);
  await show();
  await tapCard();
  expect(texts()).toContain(i18n.t('backup:errors.offline'));
  expect(linkCard()).toBeDefined();
});

test('linked and backed up: it says so, then goes', async () => {
  mockLink.mockImplementation(async () => {
    mockEmail = 'me@example.com';
    return { kind: 'backed_up' };
  });
  tour(true);
  dashboard([TX]);
  await show();
  await tapCard();
  expect(texts()).toContain('النسخ شغّال');
  await wait(LINKED_MS + 600);
  await flush();
  expect(linkCard()).toBeUndefined();
  expect(texts()).not.toContain('النسخ شغّال');
});

test('linked into a conflict or without Drive permission: the card just goes', async () => {
  mockLink.mockImplementation(async () => {
    mockEmail = 'me@example.com';
    return { kind: 'conflict' };
  });
  tour(true);
  dashboard([TX]);
  await show();
  await tapCard();
  expect(linkCard()).toBeUndefined();
});

const closeButton = () => tree!.root.findAll((n) => n.props.testID === 'link-strip-close')[0];
const reopen = async () => {
  await act(async () => tree?.unmount());
  await show();
};
/** As if the line was closed that many days ago. */
const closedAt = (times: number, ago: number) =>
  AsyncStorage.setItem(LINK_STRIP_KEY, JSON.stringify({ times, at: Date.now() - ago }));

test('the × hides the line without linking, and it stays hidden on the next start', async () => {
  tour(true);
  dashboard([TX]);
  await show();
  await act(async () => closeButton().props.onPress());
  await flush();
  expect(linkCard()).toBeUndefined();
  expect(mockLink).not.toHaveBeenCalled();
  await reopen();
  expect(linkCard()).toBeUndefined();
  expect(LINK_STRIP_RETURN_MS).toBe(30 * 24 * 60 * 60 * 1000);
});

test.each([
  ['closed once, 29 days ago: still hidden', 1, 29, false],
  ['closed once, 30 days ago: back', 1, 30, true],
  ['closed twice: never again', 2, 400, false],
])('%s', async (_name, times, days, shown) => {
  await closedAt(times, days * 24 * 60 * 60 * 1000 + 1000);
  tour(true);
  dashboard([TX]);
  await show();
  expect(Boolean(linkCard())).toBe(shown);
});

test('closed again after it came back: that was the last time', async () => {
  await closedAt(1, LINK_STRIP_RETURN_MS + 1000);
  tour(true);
  dashboard([TX]);
  await show();
  await act(async () => closeButton().props.onPress());
  await flush();
  expect(linkCard()).toBeUndefined();
  expect(JSON.parse((await AsyncStorage.getItem(LINK_STRIP_KEY))!).times).toBe(2);
});
