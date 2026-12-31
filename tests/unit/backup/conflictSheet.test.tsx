import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { HOLD_MS } from '@/components/HoldToConfirmButton';
import { ConflictSheet } from '@/features/backup/ConflictSheet';
import i18n from '@/i18n';

const mockMerge = jest.fn();
const mockKeepMine = jest.fn();
const mockRestore = jest.fn();
const mockSetDismissed = jest.fn();

let mockState: {
  conflict: {
    createdAt: number;
    persons?: number;
    occasions?: number;
    transactions?: number;
  } | null;
} = {
  conflict: { createdAt: new Date(2026, 11, 20, 15, 59, 0).getTime() },
};
let mockError: unknown = null;

jest.mock('@/features/backup/useBackup', () => ({
  useBackupState: () => ({ data: mockState }),
  useBackupActions: () => ({
    merge: { mutate: mockMerge, isPending: false, error: mockError },
    keepMine: { mutate: mockKeepMine, isPending: false, error: null },
    restore: { mutate: mockRestore, isPending: false, error: null },
  }),
  useConflictSheet: (
    selector: (s: { dismissed: boolean; setDismissed: (v: boolean) => void }) => unknown,
  ) => selector({ dismissed: false, setDismissed: mockSetDismissed }),
  backupActionErrorKey: (err: unknown) => (err ? 'backup:errors.offline' : null),
}));

beforeEach(async () => {
  jest.useFakeTimers();
  mockMerge.mockClear();
  mockKeepMine.mockClear();
  mockRestore.mockClear();
  mockSetDismissed.mockClear();
  mockError = null;
  mockState = { conflict: { createdAt: new Date(2026, 11, 20, 15, 59, 0).getTime() } };
  await i18n.changeLanguage('ar');
});

afterEach(() => jest.useRealTimers());

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const renderSheet = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ConflictSheet />
      </SafeAreaProvider>,
    );
  });
  return tree;
};

const texts = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => typeof n.props?.children === 'string')
    .map((n) => n.props.children as string);

const holdButton = (tree: ReactTestRenderer) =>
  tree.root.find((n) => n.props?.testID === 'hold-to-confirm' && n.props.onPressIn);

test('renders the 3-line top card with the usual date and time and 3 options with merge selected by default', async () => {
  const tree = await renderSheet();
  const allText = texts(tree);

  expect(allText).toContain('آخر نسخة على Drive');
  // The app's usual date, with the year and Latin digits, like every other date in the app.
  expect(allText).toContain('20 ديسمبر 2026 · 3:59 م');
  expect(allText).toContain('اضغط مطوّل ثانيتين للتأكيد');

  const mergeOpt = tree.root.find((n) => n.props?.testID === 'conflict-option-merge');
  const keepOpt = tree.root.find((n) => n.props?.testID === 'conflict-option-keepMine');
  const restoreOpt = tree.root.find((n) => n.props?.testID === 'conflict-option-restore');

  expect(mergeOpt.props.accessibilityState.selected).toBe(true);
  expect(keepOpt.props.accessibilityState.selected).toBe(false);
  expect(restoreOpt.props.accessibilityState.selected).toBe(false);
});

test('holding confirm for 2s runs the selected option and releasing early does not', async () => {
  const tree = await renderSheet();

  // Select keepMine
  await act(async () => {
    tree.root.find((n) => n.props?.testID === 'conflict-option-keepMine').props.onPress();
  });

  // Hold and release early
  await act(async () => holdButton(tree).props.onPressIn());
  await act(async () => jest.advanceTimersByTime(HOLD_MS - 500));
  await act(async () => holdButton(tree).props.onPressOut());
  await act(async () => jest.advanceTimersByTime(HOLD_MS));
  expect(mockKeepMine).not.toHaveBeenCalled();

  // Hold for full 2s
  await act(async () => holdButton(tree).props.onPressIn());
  await act(async () => jest.advanceTimersByTime(HOLD_MS));
  expect(mockKeepMine).toHaveBeenCalledTimes(1);
  expect(mockMerge).not.toHaveBeenCalled();
  expect(mockRestore).not.toHaveBeenCalled();
});

test('renders error outside and below the top card when present', async () => {
  mockError = new Error('offline');
  const tree = await renderSheet();
  const alert = tree.root.find((n) => n.props?.accessibilityRole === 'alert');
  expect(alert.props.children).toBe(i18n.t('backup:errors.offline'));

  // Verify the alert is not inside the ScrollView (top card)
  const scrollView = tree.root.find(
    (n) =>
      n.type?.displayName === 'AppScrollView' || n.props?.keyboardShouldPersistTaps === 'handled',
  );
  const alertsInCard = scrollView.findAll((n) => n.props?.accessibilityRole === 'alert');
  expect(alertsInCard).toHaveLength(0);
});

const counted = () => ({
  createdAt: new Date(2026, 9, 12, 21, 40, 0).getTime(),
  persons: 24,
  occasions: 3,
  transactions: 80,
});

const selectKeepMine = (tree: ReactTestRenderer) =>
  act(async () => {
    tree.root.find((n) => n.props?.testID === 'conflict-option-keepMine').props.onPress();
  });

test('says what Drive’s copy holds, and in red what keeping this device’s copy loses', async () => {
  mockState = { conflict: counted() };
  const tree = await renderSheet();
  expect(texts(tree)).toContain('فيها 24 شخص و3 مناسبات و80 معاملة');
  expect(texts(tree)).not.toContain('البيانات القديمة هتضيع عليك');

  await selectKeepMine(tree);
  expect(texts(tree)).toContain('البيانات القديمة هتضيع عليك');
  expect(texts(tree)).toContain(
    'مش هتقدر ترجّع 24 شخص و3 مناسبات و80 معاملة من التطبيق، ومع تالت نسخة جديدة القديمة هتتمسح من Drive.',
  );
});

test('a kind the copy has none of is left out, and English lists with commas', async () => {
  await i18n.changeLanguage('en');
  mockState = { conflict: { ...counted(), occasions: 0 } };
  const tree = await renderSheet();
  expect(texts(tree)).toContain('It holds 24 people and 80 transactions');
});

test('a conflict recorded without counts still warns', async () => {
  const tree = await renderSheet();
  expect(texts(tree).some((s) => s.startsWith('فيها '))).toBe(false);
  await selectKeepMine(tree);
  expect(texts(tree)).toContain(
    'مش هتقدر ترجّع القديم من التطبيق، ومع تالت نسخة جديدة هيتمسح من Drive.',
  );
});
