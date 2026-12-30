// The add button's "ضيف من هنا" label, and Home with nothing added (Zaki, Dec 29).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(app)/(tabs)/index';
import { Fab } from '@/components/Fab';
import * as backupModule from '@/features/backup/useBackup';
import * as dashboardModule from '@/features/home/useDashboard';
import { tourKey } from '@/features/onboarding/SectionTour';
import * as profileModule from '@/features/profile/useProfile';
import { useHomeShown } from '@/features/startup/afterHome';
import * as whatsNewModule from '@/features/updates/whatsNew';
import * as occasionsRepository from '@/services/occasions/occasionsRepository';
import * as personsRepository from '@/services/persons/personsRepository';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mounted: ReactTestRenderer[] = [];

const nothingAdded = { persons: 0, occasions: 0, recent: [] as unknown[], tourDone: true };

async function render(state: Partial<typeof nothingAdded> = {}) {
  const { persons, occasions, recent, tourDone } = { ...nothingAdded, ...state };
  await AsyncStorage.clear();
  if (tourDone) await AsyncStorage.setItem(tourKey('home'), '1');
  jest
    .spyOn(personsRepository, 'countPersonsByStatus')
    .mockResolvedValue({ all: persons, positive: 0, negative: 0, settled: persons });
  jest.spyOn(occasionsRepository, 'countActiveOccasions').mockResolvedValue(occasions);
  jest.spyOn(dashboardModule, 'useDashboard').mockReturnValue({
    loading: false,
    error: null,
    retry: jest.fn(),
    owedToMe: 0n,
    iOwe: 0n,
    net: 0n,
    recent,
  } as never);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <HomeScreen />
      </QueryClientProvider>,
    );
  });
  mounted.push(tree);
  // The store reads land on later ticks.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  return tree;
}

const label = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => n.props.testID === 'fab-label' && typeof n.type === 'string');

beforeEach(() => {
  jest.spyOn(profileModule, 'useProfile').mockReturnValue({ profile: null } as never);
  jest.spyOn(backupModule, 'useLinkedAccount').mockReturnValue({ data: null } as never);
  jest
    .spyOn(whatsNewModule, 'useWhatsNew')
    .mockReturnValue({ data: null, isPending: false } as never);
});

afterEach(() => {
  act(() => mounted.splice(0).forEach((tree) => tree.unmount()));
  jest.restoreAllMocks();
});

// The other tabs and the notification setup wait for this.
test('Home says when its data is on screen', async () => {
  useHomeShown.setState({ shown: false });
  await render();
  expect(useHomeShown.getState().shown).toBe(true);
});

// The two first steps stand on every empty Home the label was for, and beside them the + is plain
// (Zaki, Dec 29). The button can still grow the label.
test('nothing added: the two steps show and the + is plain', async () => {
  const tree = await render();
  expect(JSON.stringify(tree.toJSON())).toContain('خطوات البداية');
  expect(label(tree)).toHaveLength(0);
});

test('the add button with a label: tapping the label presses it', async () => {
  const onPress = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<Fab accessibilityLabel="ضيف" label="ضيف من هنا" onPress={onPress} />);
  });
  mounted.push(tree);
  expect(label(tree)).toHaveLength(1);
  const press = tree.root
    .findAll((n) => n.props.testID === 'fab-label')[0]
    .findAll((n) => n.props.accessible === false && typeof n.props.onPress === 'function')[0];
  act(() => press.props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
});

test.each([
  ['a person', { persons: 1 }],
  ['an occasion', { occasions: 1 }],
  [
    'a transaction',
    {
      recent: [
        { id: 't', personName: 'م', amountMinor: 100n, direction: 'PAID', date: '2026-12-29' },
      ],
    },
  ],
  ['the tour not finished', { tourDone: false }],
])('%s: no label', async (_name, state) => {
  expect(label(await render(state))).toHaveLength(0);
});

test('"What\'s new" on top: no label', async () => {
  jest
    .spyOn(whatsNewModule, 'useWhatsNew')
    .mockReturnValue({ data: { open: true }, isPending: false } as never);
  expect(label(await render())).toHaveLength(0);
});
