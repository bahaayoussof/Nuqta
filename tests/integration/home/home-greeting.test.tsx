// Drive backup trial: Home greets with the linked Google account's name and photo, and falls back
// to the name typed on the welcome screen ("Use without an account").
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(app)/(tabs)/index';
import * as backupModule from '@/features/backup/useBackup';
import * as dashboardModule from '@/features/home/useDashboard';
import * as profileModule from '@/features/profile/useProfile';
import i18n from '@/i18n';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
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
    summary: { receivedMinor: 0, paidMinor: 0, netMinor: 0, direction: 'settled' },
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

const texts = () => tree!.root.findAllByType(Text).map((n) => String(n.props.children));
const photos = () => tree!.root.findAll((n) => n.props?.testID === 'home-google-photo');
const localName = (displayName: string | null) =>
  jest
    .spyOn(profileModule, 'useProfile')
    .mockReturnValue({ profile: { displayName, currency: 'EGP' } } as never);

test('linked: the Google name and photo lead, over the local name', () => {
  localName('Local');
  render({ email: 'me@example.com', name: 'Zaki Youssef', photo: 'https://lh3.example/p.jpg' });
  expect(texts()).toContain(i18n.t('home:greeting.named', { name: 'Zaki Youssef' }));
  expect(photos()[0]?.props.source).toEqual({ uri: 'https://lh3.example/p.jpg' });
});

test('not linked: the name typed on the welcome screen, no photo', () => {
  localName('Zaki');
  render(null);
  expect(texts()).toContain(i18n.t('home:greeting.named', { name: 'Zaki' }));
  expect(photos()).toHaveLength(0);
});

test('linked without a Google name: falls back to the local name, then the plain greeting', () => {
  localName(null);
  render({ email: 'me@example.com', name: null, photo: null });
  expect(texts()).toContain(i18n.t('home:greeting.plain'));
});
