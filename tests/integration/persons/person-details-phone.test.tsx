// Person Details with every kind of stored phone: the display path never throws (crash
// 2026-12-17, ReferenceError on `formatPhoneDisplay`). An unparseable number shows as stored.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import PersonDetailsScreen from '@/app/(app)/person/[id]/index';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let local: LocalHarness;
let tree: ReactTestRenderer | undefined;

beforeEach(async () => {
  local = await openLocalHarness();
});

afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = undefined;
  local.close();
});

const allText = (t: ReactTestRenderer) =>
  t.root
    .findAll((n) => n.type === Text)
    .map((n) => String(n.props.children))
    .join('\n');

/** Waits up to 3 s (full-suite load) for the person's name to render. */
async function waitForName(t: ReactTestRenderer, name: string) {
  for (let i = 0; i < 300 && !allText(t).includes(name); i++) {
    await act(() => new Promise((r) => setTimeout(r, 10)));
  }
  expect(allText(t)).toContain(name);
}

test.each([
  ['local', '01012345678', /1012345678|10 12345678/],
  ['E.164', '+201012345678', /\+20 10 12345678/],
  ['unparseable', 'abc', /abc/],
  ['empty', '', null],
  ['null', null, null],
] as const)(
  'renders with a %s phone (%p)',
  async (_case, phone, shown) => {
    const person = await local.seedPerson({ name: 'محمد', phone });
    mockParams.id = person.id;
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });

    await act(async () => {
      tree = create(
        <QueryClientProvider client={qc}>
          <PersonDetailsScreen />
        </QueryClientProvider>,
      );
    });
    await waitForName(tree!, 'محمد');

    if (shown) expect(allText(tree!)).toMatch(shown);
  },
  15_000,
); // the first render loads the screen's modules: ~3.5 s alone, more under full-suite load
