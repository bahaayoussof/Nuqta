// Phone report, Dec 25: with the keyboard open, saving a person without a name left "اكتب اسم الشخص."
// above the visible part, so the button seemed dead. Every form now scrolls to its first wrong field.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ScrollView, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import NewOccasionScreen from '@/app/(app)/occasion/new';
import NewPersonScreen from '@/app/(app)/person/new';
import SupportScreen from '@/app/(app)/support';
import NewTransactionScreen from '@/app/(app)/transaction/new';
import { AddPersonSheet } from '@/features/persons/AddPersonSheet';
import { EditItemSheet } from '@/features/sheetImport/EditItemSheet';
import type { ImportItem } from '@/features/sheetImport/plan';
import i18n from '@/i18n';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockRouter = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let local: LocalHarness;
let client: QueryClient;
let tree: ReactTestRenderer | null = null;

beforeEach(async () => {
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
});

const settle = () =>
  act(async () => {
    // Longer than a frame: the scroll waits for one.
    await new Promise((r) => setTimeout(r, 60));
  });

/** What the phone would measure: the visible part, and every field at one place. */
const VISIBLE = { top: 200, height: 300 };
let place: { y: number; height: number; contentY: number };
/** The texts of the field each scroll went to, and how far it scrolled. */
let scrolls: { field: string[]; y: number }[];

const textsIn = (node: ReactTestInstance) =>
  node.findAllByType(Text).map((n) => [n.props.children].flat().join(''));

type Measured = { measureInWindow: jest.Mock; measureLayout: jest.Mock; scrollTo: jest.Mock };

async function show(element: React.ReactElement) {
  await act(async () => {
    tree = create(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  });
  await settle();
  scrolls = [];
  let asked: unknown = null;
  // The test preset gives every view the same methods.
  const native = tree!.root.findAllByType(ScrollView)[0].instance as unknown as Measured & {
    getInnerViewRef: jest.Mock;
  };
  native.getInnerViewRef.mockReturnValue({});
  native.measureInWindow.mockImplementation(function (this: unknown, cb: (...n: number[]) => void) {
    if (tree!.root.findAllByType(ScrollView).some((s) => s.instance === this)) {
      return cb(0, VISIBLE.top, 300, VISIBLE.height);
    }
    asked = this;
    cb(0, place.y, 300, place.height);
  });
  native.measureLayout.mockImplementation((_to: unknown, cb: (...n: number[]) => void) =>
    cb(0, place.contentY, 300, place.height),
  );
  native.scrollTo.mockImplementation(({ y }: { y: number }) => {
    const field = tree!.root.findAll((n) => n.instance === asked)[0];
    scrolls.push({ field: textsIn(field), y });
  });
}

const press = async (label: string) => {
  await act(async () =>
    tree!.root
      .findAll((n) => n.props?.label === label && typeof n.props.onPress === 'function')
      .at(-1)!
      .props.onPress(),
  );
  await settle();
};
const input = (label: string) =>
  tree!.root.findAll(
    (n) => n.props?.label === label && typeof n.props.onChangeText === 'function',
  )[0].props;

const item: ImportItem = {
  id: '1',
  line: 2,
  name: '',
  direction: 'RECEIVED',
  amountMinor: 5000,
  amountProblem: null,
  amountText: '50',
  date: '2026-01-05',
  note: '',
  included: true,
};

beforeEach(() => {
  // Above the visible part, as in the report.
  place = { y: 60, height: 90, contentY: 0 };
});

const sheet = <AddPersonSheet visible onClose={jest.fn()} onAdded={jest.fn()} />;

test.each([
  ['the add-person sheet', sheet, 'persons:form.save', 'persons:form.nameRequired'],
  [
    'the person page',
    <NewPersonScreen key="p" />,
    'persons:form.save',
    'persons:form.nameRequired',
  ],
  [
    'an occasion',
    <NewOccasionScreen key="o" />,
    'occasions:form.save',
    'occasions:form.titleRequired',
  ],
  [
    'the support page',
    <SupportScreen key="s" />,
    'settings:support.send',
    'settings:support.messageRequired',
  ],
  [
    'a row of the import',
    <EditItemSheet key="i" item={item} onClose={jest.fn()} onSave={jest.fn()} />,
    'settings:sheetImport.edit.save',
    'settings:sheetImport.edit.nameRequired',
  ],
])(
  '%s: save scrolls to the first field that is wrong, on every press',
  async (_, el, save, error) => {
    await show(el);
    await press(i18n.t(save));
    expect(scrolls).toHaveLength(1);
    expect(scrolls[0].field).toContain(i18n.t(error));
    await press(i18n.t(save));
    expect(scrolls).toHaveLength(2);
  },
);

test('a transaction: the amount first, then the person', async () => {
  await local.seedPerson({ name: 'محمد' });
  await show(<NewTransactionScreen />);
  await press(i18n.t('transactions:form.save'));
  expect(scrolls).toHaveLength(1);
  expect(scrolls[0].field).toContain(i18n.t('transactions:form.amount'));

  const amount = tree!.root.findAll(
    (n) => n.props?.keyboardType === 'decimal-pad' && typeof n.props.onChangeText === 'function',
  )[0];
  await act(async () => amount.props.onChangeText('250'));
  await press(i18n.t('transactions:form.save'));
  expect(scrolls).toHaveLength(2);
  expect(scrolls[1].field[0]).toBe(i18n.t('transactions:form.person'));
});

test('how far: nothing when it is in view, the field’s top, or its end when it is too tall', async () => {
  await show(sheet);
  const save = i18n.t('persons:form.save');
  place = { y: 210, height: 90, contentY: 0 };
  await press(save);
  expect(scrolls).toEqual([]);
  place = { y: 450, height: 90, contentY: 400 }; // its end is under the keyboard
  await press(save);
  place = { y: 100, height: 340, contentY: 100 }; // the error at its end must show
  await press(save);
  expect(scrolls.map((s) => s.y)).toEqual([384, 140]);
});

test('a hint that comes up while typing is brought into view, once; focusing does not', async () => {
  const { name } = await local.seedPerson({ name: 'محمد' });
  await show(<NewPersonScreen />);
  place = { y: 450, height: 90, contentY: 400 }; // its end is under the keyboard
  const label = i18n.t('persons:form.name');
  const field = () =>
    tree!.root.findAll(
      (n) => n.props?.accessibilityLabel === label && typeof n.props.onFocus === 'function',
    )[0].props;
  await act(async () => field().onFocus({}));
  await act(async () => input(label).onChangeText('محم'));
  await settle();
  expect(scrolls).toEqual([]);
  await act(async () => input(label).onChangeText(name as string));
  await settle();
  expect(scrolls).toHaveLength(1);
  expect(scrolls[0].field).toContain(i18n.t('persons:form.nameExists'));
  await act(async () => field().onBlur({}));
  await act(async () => field().onFocus({}));
  await settle();
  expect(scrolls).toHaveLength(1);
});

test('leaving a field with an error, or fixing one, never moves the form', async () => {
  await show(sheet);
  const name = i18n.t('persons:form.name');
  await act(async () => input(name).onChangeText('م'));
  await act(async () => input(name).onBlur());
  await settle();
  expect(textsIn(tree!.root)).toContain(i18n.t('persons:form.nameTooShort'));
  expect(scrolls).toEqual([]);
  await press(i18n.t('persons:form.save'));
  expect(scrolls).toHaveLength(1);
  await act(async () => input(name).onChangeText('محمد'));
  await act(async () => input(name).onChangeText(''));
  await settle();
  expect(scrolls).toHaveLength(1);
});
