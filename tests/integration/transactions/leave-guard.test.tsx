// Improvement 4: closing a form with unsaved text asks first (the ✕ and Android's back); a form with
// nothing changed closes at once, and a save never asks.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BackHandler, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import EditPersonScreen from '@/app/(app)/person/[id]/edit';
import EditOccasionScreen from '@/app/(app)/occasion/[id]/edit';
import NewOccasionScreen from '@/app/(app)/occasion/new';
import NewPersonScreen from '@/app/(app)/person/new';
import NewTransactionScreen from '@/app/(app)/transaction/new';
import { Button } from '@/components/Button';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import i18n from '@/i18n';
import { formatCalendarDate, formatMonthYear, todayIso } from '@/lib/dates';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockParams: { id?: string; personId?: string } = {};
const mockRouter = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
  useNavigation: () => ({ addListener: () => () => undefined }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let local: LocalHarness;
let client: QueryClient;
let tree: ReactTestRenderer | null = null;
/** What Android's back would call, newest first; false = nobody took it, so the screen closes. */
let backHandlers: (() => boolean | null | undefined)[];

beforeEach(async () => {
  jest.clearAllMocks();
  delete mockParams.id;
  backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.unshift(handler);
    return { remove: () => (backHandlers = backHandlers.filter((h) => h !== handler)) } as never;
  });
  local = await openLocalHarness();
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = null;
  client.clear();
  local.close();
  jest.restoreAllMocks();
});

const texts = () => tree!.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function show(screen: React.ReactElement) {
  await act(async () => {
    tree = create(<QueryClientProvider client={client}>{screen}</QueryClientProvider>);
  });
  await settle();
}

const type = (label: string, value: string) =>
  act(async () =>
    tree!.root
      .findAll((n) => n.props?.label === label && typeof n.props.onChangeText === 'function')[0]
      .props.onChangeText(value),
  );
const press = async (match: (props: Record<string, unknown>) => boolean) => {
  await act(async () =>
    tree!.root
      .findAll((n) => typeof n.props?.onPress === 'function' && match(n.props))[0]
      .props.onPress(),
  );
  await settle();
};
const close = (label: string) => press((p) => p.accessibilityLabel === label);
const tap = (label: string) => press((p) => p.label === label);
const asking = () =>
  tree!.root.findAll(
    (n) => n.props?.title === i18n.t('common:discard.title') && n.props.visible === true,
  ).length > 0;
const back = async () => {
  let taken = false;
  await act(async () => {
    taken = backHandlers.some((handler) => handler() === true);
  });
  return taken;
};

test.each([
  ['person', <NewPersonScreen key="p" />, 'persons:form.close', 'persons:form.name'],
  ['occasion', <NewOccasionScreen key="o" />, 'occasions:form.close', 'occasions:form.title'],
])('new %s: closes at once when empty, asks once something is typed', async (_, el, x, field) => {
  await show(el);
  expect(await back()).toBe(false);
  await close(i18n.t(x));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);

  await type(i18n.t(field), 'أحمد');
  await close(i18n.t(x));
  expect(asking()).toBe(true);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  await tap(i18n.t('common:discard.stay'));
  expect(asking()).toBe(false);

  expect(await back()).toBe(true);
  expect(asking()).toBe(true);
  await tap(i18n.t('common:discard.confirm'));
  expect(mockRouter.back).toHaveBeenCalledTimes(2);
});

test('text typed and then removed is not a change', async () => {
  await show(<NewPersonScreen />);
  await type(i18n.t('persons:form.name'), 'أحمد');
  await type(i18n.t('persons:form.name'), '');
  expect(await back()).toBe(false);
  await close(i18n.t('persons:form.close'));
  expect(asking()).toBe(false);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

test('editing: an unchanged person closes at once, a changed one asks, a save does not', async () => {
  mockParams.id = (await local.seedPerson({ name: 'محمد', phone: '+201012345678' })).id;
  await show(<EditPersonScreen />);
  await close(i18n.t('persons:form.close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);

  await type(i18n.t('persons:form.name'), 'محمود');
  await close(i18n.t('persons:form.close'));
  expect(asking()).toBe(true);
  await tap(i18n.t('common:discard.stay'));
  await tap(i18n.t('persons:form.save'));
  expect(asking()).toBe(false);
  expect(mockRouter.back).toHaveBeenCalledTimes(2);
  expect((await local.store.get('person', mockParams.id))?.name).toBe('محمود');
});

test('a transaction with an amount asks', async () => {
  await local.seedPerson({ name: 'محمد' });
  await show(<NewTransactionScreen />);
  const amount = tree!.root.findAll(
    (n) => n.props?.keyboardType === 'decimal-pad' && typeof n.props.onChangeText === 'function',
  )[0];
  await act(async () => amount.props.onChangeText('250'));
  await press((p) => p.accessibilityLabel === i18n.t('transactions:form.close') && !p.onClose);
  expect(asking()).toBe(true);
  expect(mockRouter.back).not.toHaveBeenCalled();
});

// Zaki, Dec 24: no "today" button; an empty date opens on today, and the field takes it.
describe('the date sheet', () => {
  const calendar = () => tree!.root.findAllByType(DatePickerSheet).find((n) => n.props.visible)!;
  const fieldShows = (iso: string) =>
    tree!.root.findAll((n) => n.props?.value === formatCalendarDate(iso, 'ar')).length > 0;
  const buttons = () =>
    calendar()
      .findAllByType(Button)
      .map((n) => n.props.label);

  test('occasion: opening it chooses today, closing keeps it, clearing empties it', async () => {
    await show(<NewOccasionScreen />);
    expect(fieldShows(todayIso())).toBe(false); // never opened: stays empty
    await tap(i18n.t('occasions:form.date'));
    expect(calendar().props.selected).toBe(todayIso());
    expect(buttons()).toEqual([i18n.t('occasions:date.clear')]);
    await act(async () => calendar().props.onClose());
    expect(fieldShows(todayIso())).toBe(true);
    // It would be saved, so leaving asks, like the type.
    expect(await back()).toBe(true);
    await tap(i18n.t('common:discard.stay'));

    await tap(i18n.t('occasions:form.date'));
    await act(async () => calendar().props.clear.onPress());
    expect(fieldShows(todayIso())).toBe(false);
    expect(await back()).toBe(false); // back to nothing
    await tap(i18n.t('occasions:form.date'));
    expect(calendar().props.selected).toBe(todayIso());
  });

  test('occasion: today is the phone’s own date, just after midnight too', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 25, 0, 5), doNotFake: ['setTimeout'] });
    try {
      await show(<NewOccasionScreen />);
      await tap(i18n.t('occasions:form.date'));
      expect(calendar().props.selected).toBe('2026-12-25');
    } finally {
      jest.useRealTimers();
    }
  });

  test('a date that is there stays, on its own month', async () => {
    mockParams.id = (
      await local.seedOccasion({
        title: 'فرح',
        occasion_type: 'wedding',
        occasion_date: '2025-03-09',
      })
    ).id;
    await show(<EditOccasionScreen />);
    await tap(i18n.t('occasions:form.date'));
    expect(calendar().props.selected).toBe('2025-03-09');
    expect(texts()).toContain(formatMonthYear(2025, 3, 'ar'));
    await act(async () => calendar().props.onClose());
    expect(await back()).toBe(false); // nothing changed
  });

  test('transaction: no button under the calendar', async () => {
    await local.seedPerson({ name: 'محمد' });
    await show(<NewTransactionScreen />);
    await tap(i18n.t('transactions:form.date'));
    expect(calendar().props.selected).toBe(todayIso());
    expect(buttons()).toEqual([]);
  });
});
