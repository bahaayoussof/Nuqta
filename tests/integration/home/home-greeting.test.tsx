// Drive backup trial: Home greets with the linked Google account's name, and falls back to the
// name typed on the welcome screen ("Use without an account"). The photo is not shown on Home.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(app)/(tabs)/index';
import { FadedAvatar } from '@/features/backup/FadedAvatar';
import * as backupModule from '@/features/backup/useBackup';
import * as dashboardModule from '@/features/home/useDashboard';
import * as profileModule from '@/features/profile/useProfile';
import i18n from '@/i18n';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer | null = null;

beforeEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  jest.spyOn(dashboardModule, 'useDashboard').mockReturnValue({
    loading: false,
    error: null,
    retry: jest.fn(),
    transactions: [],
    owedToMe: 0n,
    iOwe: 0n,
    net: 0n,
    recent: [],
    months: [],
  } as never);
});

afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
});

function render(account: { email: string; name: string | null; photo: string | null } | null) {
  jest.spyOn(backupModule, 'useLinkedAccount').mockReturnValue({ data: account } as never);
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <HomeScreen />
      </QueryClientProvider>,
    );
  });
}

// The greeting nests the name in its own <Text>; read a node's text the way it draws.
const plain = (c: unknown): string =>
  Array.isArray(c)
    ? c.map(plain).join('')
    : c && typeof c === 'object'
      ? plain((c as { props: { children: unknown } }).props.children)
      : c == null || c === false
        ? ''
        : String(c);
const texts = () => tree!.root.findAllByType(Text).map((n) => plain(n.props.children));
const photo = () => tree!.root.findByType(FadedAvatar).props.photo;
const localName = (displayName: string | null) =>
  jest
    .spyOn(profileModule, 'useProfile')
    .mockReturnValue({ profile: { displayName, currency: 'EGP' } } as never);

test('linked: the saved name leads (linking saves Google’s, an edit replaces it); Google photo in the avatar', () => {
  localName('Zaki');
  render({ email: 'me@example.com', name: 'Zaki Youssef', photo: 'https://lh3.example/p.jpg' });
  expect(texts()).toContain(i18n.t('home:greeting.named', { name: 'Zaki' }));
  expect(photo()).toBe('https://lh3.example/p.jpg');
});

test('linked before the name was saved: the Google name fills in', () => {
  localName(null);
  render({ email: 'me@example.com', name: 'Zaki Youssef', photo: null });
  expect(texts()).toContain(i18n.t('home:greeting.named', { name: 'Zaki Youssef' }));
});

test('not linked: the name typed on the welcome screen', () => {
  localName('Zaki');
  render(null);
  expect(texts()).toContain(i18n.t('home:greeting.named', { name: 'Zaki' }));
});

test('linked without a Google name: falls back to the local name, then the plain greeting', () => {
  localName(null);
  render({ email: 'me@example.com', name: null, photo: null });
  expect(texts()).toContain(i18n.t('home:greeting.plain'));
});
