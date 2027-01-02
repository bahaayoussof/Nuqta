// The Home tour's own rules: which parts it lights, what saves it as seen, and that Home goes back to
// its top when it ends (spec 021, findings 4 and 6).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RefObject } from 'react';
import { Modal, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Path } from 'react-native-svg';

import { tabBarRef } from '@/components/BottomNavigation';
import { Button } from '@/components/Button';
import { holePath } from '@/features/onboarding/CoachMark';
import { HomeTour } from '@/features/onboarding/HomeTour';
import { tourKey } from '@/features/onboarding/SectionTour';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

/** A part of the screen at this height, 100 wide and 50 high. */
const part = (y: number): RefObject<ViewInstance | null> => ({
  current: {
    measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) =>
      cb(10, y, 100, 50),
  } as unknown as ViewInstance,
});
/** The ring around that part, with the part's own corner. */
const ringAt = (y: number, corner: number) =>
  holePath({ x: 4, y: y - 6, r: 116, b: y + 56 }, corner + 6);

const scroll = { scrollTo: jest.fn(), scrollToEnd: jest.fn() };
let tree: ReactTestRenderer;

/** Long enough for the mark to be read and the lit part measured. */
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 200)));
const open = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await act(async () => {
    tree = create(
      <QueryClientProvider client={client}>
        <HomeTour
          ready
          scrollRef={{ current: scroll as unknown as ScrollViewInstance }}
          summaryRef={part(100)}
          addRef={part(300)}
        />
      </QueryClientProvider>,
    );
  });
  await settle();
};
const shows = () => tree.root.findAllByType(Modal).length > 0;
const ring = () => tree.root.findAllByType(Path).find((p) => p.props.fill === 'none')?.props.d;
const press = (label: string) =>
  act(async () =>
    tree.root
      .findAllByType(Button)
      .find((b) => b.props.label === label)!
      .props.onPress(),
  );

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  tabBarRef.current = part(500).current;
});
afterEach(async () => {
  await act(async () => tree.unmount());
  tabBarRef.current = null;
});

/** Waits for the ring: the first open of the run also loads the modules it needs. */
const ringOf = async () => {
  for (let i = 0; i < 20 && !ring(); i++) await settle();
  return ring();
};

test('it lights the summary, then the add button, then the tabs', async () => {
  await open();
  expect(await ringOf()).toBe(ringAt(100, 0));
  await press('التالي');
  await settle();
  expect(await ringOf()).toBe(ringAt(300, 28));
  await press('التالي');
  await settle();
  expect(await ringOf()).toBe(ringAt(500, 16));
});

const ways: [string, number, () => Promise<unknown>][] = [
  ['"Skip"', 0, () => press('تخطي')],
  ['"Done"', 2, () => press('تم')],
  ['Back', 1, async () => act(async () => tree.root.findByType(Modal).props.onRequestClose())],
];
test.each(ways)('%s saves it as seen and takes Home back to its top', async (_, taps, leave) => {
  await open();
  for (let i = 0; i < taps; i++) await press('التالي');
  expect(await AsyncStorage.getItem(tourKey('home'))).toBeNull();
  scroll.scrollTo.mockClear();
  await leave();
  await settle();
  expect(shows()).toBe(false);
  expect(await AsyncStorage.getItem(tourKey('home'))).toBe('1');
  expect(scroll.scrollTo.mock.calls).toEqual([[{ y: 0, animated: false }]]);

  // The next start of the app.
  await act(async () => tree.unmount());
  await open();
  expect(shows()).toBe(false);
});

test('left half way, it starts again from the first step', async () => {
  await open();
  await press('التالي');
  await act(async () => tree.unmount());
  await open();
  expect(await ringOf()).toBe(ringAt(100, 0));
});
