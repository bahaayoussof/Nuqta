// Home before and just after the first transaction (Zaki, Dec 29): the two first steps once the
// tour is over, then the "Link account" line above the recent transactions while unlinked.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StyleSheet, Text } from 'react-native';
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
    (n) => n.props.label === label && typeof n.props.onPress === 'function',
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

test('tour not over: the old empty list, no steps', async () => {
  tour(false);
  dashboard([]);
  await show();
  expect(texts()).toContain(i18n.t('home:recent.empty'));
  expect(texts()).not.toContain(i18n.t('home:getStarted.title'));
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
  expect(mockPush).toHaveBeenCalledWith('/transaction/new');
});

test.each([
  [0, 21],
  [1, 0],
])('%i person: the steps sit in the middle until the second button shows', async (people, down) => {
  mockPeople = people;
  tour(true);
  dashboard([]);
  await show();
  const [button] = tree!.root.findAll(
    (n) =>
      typeof n.props.onLayout === 'function' && n.props.accessibilityElementsHidden !== undefined,
  );
  await act(async () => button.props.onLayout({ nativeEvent: { layout: { height: 30 } } }));
  const steps = tree!.root.findAll(
    (n) => n.props.testID === 'get-started-steps' && typeof n.type === 'string',
  )[0];
  expect(StyleSheet.flatten(steps.props.style).transform).toEqual([{ translateY: down }]);
});

test('a notebook with transactions: no steps; the card only while unlinked', async () => {
  tour(true);
  dashboard([TX]);
  await show();
  expect(texts()).not.toContain('خطوات البداية');
  expect(texts()).toContain('اربط الدفتر بحسابك');
  expect(texts()).toContain('اربط الحساب');
  expect(texts().indexOf('اربط الحساب')).toBeLessThan(texts().indexOf(i18n.t('home:recent.title')));

  await act(async () => tree?.unmount());
  mockEmail = 'me@example.com';
  await show();
  expect(linkCard()).toBeUndefined();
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
  expect(texts()).toContain('اربط الدفتر بحسابك');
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
