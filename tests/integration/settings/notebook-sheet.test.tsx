// Settings → "بياناتك" → "تصدير الشيت" (Zaki, Dec 25, look B): the row saves straight away (no
// small sheet in between) and says so while it saves; then one result sheet, look 2: a state icon
// by the title, one file card with the folder and a small "تغيير", Share and Open side by side, no
// Done; a failed save keeps the frame, filled button first. Leaving the picker shows nothing.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SettingsRow } from '@/components/SettingsRow';
import { displayFileName } from '@/features/sheetExport/exportFolder';
import { FADE_MS, STAGE_MS, useNotebookExport } from '@/features/sheetExport/NotebookSheet';
import i18n from '@/i18n';
import { SheetExportError } from '@/services/sheetExport/sheetExportService';

const mockExport = jest.fn();
const mockShare = jest.fn();
const mockOpen = jest.fn();
const mockCanOpen = jest.fn();
const mockCanShare = jest.fn();
const mockRead = jest.fn();
jest.mock('@/services/sheetExport/sheetExportService', () => {
  const actual = jest.requireActual('@/services/sheetExport/sheetExportService');
  return {
    ...actual,
    hasExportData: async () => {
      const data = await mockRead();
      return data.persons.length + data.transactions.length + data.occasions.length > 0;
    },
    // The real export reports its stages as it goes; here they come once the mock answers.
    exportNotebook: async (
      language: string,
      today: string,
      {
        pick,
        into,
        onStage,
      }: { pick?: boolean; into?: string; onStage?: (s: string, f?: string | null) => void },
    ) => {
      try {
        const out = await mockExport(language, today, {
          pick: pick ?? false,
          ...(into ? { into } : {}),
        });
        if (out?.status === 'saved') {
          onStage?.('read');
          onStage?.('build');
          onStage?.('write', out.folder);
        }
        return out;
      } catch (e) {
        const { category, folder } = e as { category?: string; folder?: string | null };
        if (category === 'read_failed') onStage?.('read');
        if (category !== 'read_failed' && folder && !pick) {
          onStage?.('read');
          onStage?.('build');
          onStage?.('write', folder);
        }
        throw e;
      }
    },
    shareNotebook: (...a: unknown[]) => mockShare(...a),
    openNotebook: (...a: unknown[]) => mockOpen(...a),
    canOpenNotebook: (...a: unknown[]) => mockCanOpen(...a),
    canShare: () => mockCanShare(),
    clearShareCopies: () => undefined,
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const saved = {
  status: 'saved' as const,
  fileName: 'دفتر النقطة 2026-12-25.xlsx',
  folder: 'Documents',
  uri: 'content://x/document/primary%3ADocuments%2Ffile.xlsx',
  bytes: new Uint8Array([1]),
  people: 2,
  transactions: 3,
};
const k = (key: string, o?: Record<string, unknown>) => i18n.t(`settings:sheetExport.${key}`, o);
// A line naming a folder, as the screen shows it: the name isolated, the line in the app's direction.
const RLM = '\u200F';
const LRM = '\u200E';
const kf = (key: string, folder: string, mark = RLM) =>
  `${mark}${k(key, { folder: `\u2068${folder}\u2069` })}`;

let tree: ReactTestRenderer;
let qc: QueryClient;
function Harness() {
  const { exportRow, sheet } = useNotebookExport();
  return (
    <>
      <SettingsRow
        icon="export"
        label={i18n.t('settings:rows.export')}
        caption={exportRow.caption}
        onPress={exportRow.onPress}
      />
      {sheet}
    </>
  );
}

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.setItem('nuqta.language', 'ar');
  await i18n.changeLanguage('ar');
  [mockExport, mockShare, mockOpen, mockCanOpen, mockCanShare, mockRead].forEach((m) =>
    m.mockReset(),
  );
  mockRead.mockResolvedValue({ persons: [{}, {}], transactions: [{}], occasions: [] });
  mockCanShare.mockReturnValue(true);
  mockCanOpen.mockResolvedValue(true);
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
});
afterEach(async () => {
  await act(async () => tree.unmount());
  jest.useRealTimers();
  qc.clear();
  await i18n.changeLanguage('ar');
});

// Each line of the saving state stays 700 ms: time is moved on by hand.
// React renders (and schedules the next line) between small steps of time.
const settle = async (ms = 3000) => {
  for (let passed = 0; passed <= ms; passed += 50) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(Math.min(50, ms));
    });
  }
};
async function open() {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <Harness />
      </QueryClientProvider>,
    );
  });
  await settle();
}
const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
const exportRow = () => tree.root.findByType(SettingsRow);
const shown = () => tree.root.findAllByType(BottomSheet).some((b) => b.props.visible);
const buttons = () => tree.root.findAllByType(Button).map((b) => b.props.label as string);
const button = (label: string) =>
  tree.root.findAllByType(Button).find((b) => b.props.label === label)!;
const change = () =>
  tree.root.findAll(
    (n) => n.props.accessibilityLabel === k('changeFolder') && n.props.hitSlop !== undefined,
  )[0]!;
const icons = () => tree.root.findAllByType(Icon).map((i) => i.props.name as string);
const press = (fn: () => unknown) => act(async () => void (await fn()));

test('an empty notebook: the row says so and can’t be pressed', async () => {
  mockRead.mockResolvedValue({ persons: [], transactions: [], occasions: [] });
  await open();
  expect(exportRow().props.caption).toBe(k('exportEmpty'));
  expect(exportRow().props.onPress).toBeUndefined();
});

test('while it saves: the sheet shows the lines one after another, then fades into the result', async () => {
  let finish!: (v: unknown) => void;
  mockExport.mockReturnValue(new Promise((r) => (finish = r)));
  await open();
  await press(() => exportRow().props.onPress());
  await settle(0);
  // No "Saving…" on the row any more; a second tap does nothing.
  expect(exportRow().props.caption).toBeNull();
  expect(exportRow().props.onPress).toBeUndefined();
  expect(shown()).toBe(false);
  await act(async () => finish(saved));
  await settle(0);
  expect(shown()).toBe(true);
  expect(texts()).toContain(k('savingTitle'));
  // One line at first; the next comes under it once the first is ticked.
  expect(texts()).toContain(k('stepRead'));
  expect(texts()).not.toContain(k('stepBuild'));
  // ✕ and Back do nothing while it saves, and ✕ is faded.
  expect(tree.root.findByType(BottomSheet).props.cancelDisabled).toBe(true);
  await press(() => tree.root.findByType(BottomSheet).props.onClose());
  expect(shown()).toBe(true);
  // The buttons to come are there already, faded, so nothing moves at the end.
  expect(tree.root.findAllByType(Button).map((b) => b.props.disabled)).toEqual([true, true]);
  expect(tree.root.findAllByType(Button).map((b) => b.props.icon)).toEqual(['share', undefined]);
  await settle(STAGE_MS);
  expect(texts()).toEqual(expect.arrayContaining([k('stepRead'), k('stepBuild')]));
  expect(texts()).not.toContain(kf('stepWrite', 'Documents'));
  await settle(STAGE_MS);
  expect(texts()).toContain(kf('stepWrite', 'Documents'));
  expect(texts()).not.toContain(k('savedTitle'));
  await settle(STAGE_MS);
  expect(texts()).toContain(k('savedTitle'));
  expect(tree.root.findByType(BottomSheet).props.cancelDisabled).toBe(false);
});

// Zaki, Dec 31: the steps don't rush; a tick covers its spinner; the result comes in over the lines.
test('a tick fades in over its spinner, then the lines fade away from over the result', async () => {
  // A native-driven animation ends at once in tests; on the JS driver it takes its time.
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) => timing(value, { ...config, useNativeDriver: false }));
  mockExport.mockResolvedValue(saved);
  await open();
  await press(() => exportRow().props.onPress());
  await settle(0);
  const spinners = () => tree.root.findAllByType(ActivityIndicator).length;
  const ticks = () => icons().filter((n) => n === 'checkCircle').length;
  // The title's spinner and the first line's.
  expect([spinners(), ticks()]).toEqual([2, 0]);
  await settle(STAGE_MS - 100);
  expect(texts()).not.toContain(k('stepBuild'));
  await settle(100);
  // Mid-fade: the first line's spinner is still under its tick.
  expect([spinners(), ticks()]).toEqual([3, 1]);
  await settle(FADE_MS);
  expect([spinners(), ticks()]).toEqual([2, 1]);
  for (let i = 0; i < 100 && !texts().includes(k('savedTitle')); i++) {
    await act(async () => void (await jest.advanceTimersByTimeAsync(20)));
  }
  // The result is there with the lines still over it, on their way out.
  expect(texts()).toEqual(expect.arrayContaining([k('change'), k('stepRead')]));
  await settle(FADE_MS);
  expect(texts()).not.toContain(k('stepRead'));
  expect(texts()).toContain(k('change'));
  jest.restoreAllMocks();
});

test('with “remove animations” on, the result replaces the lines at once', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  mockExport.mockResolvedValue(saved);
  await open();
  await press(() => exportRow().props.onPress());
  for (let i = 0; i < 200 && !texts().includes(k('savedTitle')); i++) {
    await act(async () => void (await jest.advanceTimersByTimeAsync(20)));
  }
  expect(texts()).toContain(k('change'));
  expect(texts()).not.toContain(k('stepRead'));
  jest.restoreAllMocks();
});

test('export saves at once: the file card, a small Change, Share and Open side by side, no Done', async () => {
  mockExport.mockResolvedValue(saved);
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  expect(mockExport).toHaveBeenCalledWith('ar', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), {
    pick: false,
  });
  expect(texts()).toEqual(
    expect.arrayContaining([
      k('savedTitle'),
      // On screen the date and extension are kept left to right; a screen reader gets the name.
      displayFileName(saved.fileName),
      kf('folder', 'Documents'),
      k('change'),
    ]),
  );
  expect(
    tree.root.findAll((n) => n.props.accessibilityLabel === saved.fileName && n.type === Text),
  ).toHaveLength(1);
  // No counts on the card (Zaki): the file's name only.
  expect(texts().join(' ')).not.toMatch(/2 |3 /);
  expect(icons()).toEqual(expect.arrayContaining(['checkCircle', 'fileSheet', 'folder', 'pen']));
  // Share carries the share icon at its start (Zaki, Dec 25); Open the file stays words only.
  expect(tree.root.findAllByType(Button).map((b) => b.props.icon)).toEqual(['share', undefined]);
  expect(tree.root.findAllByType(SettingsRow)).toHaveLength(1); // only the export row itself
  expect(buttons()).toEqual([k('share'), k('open')]);
  // Share and Open: one row, each half of it, the filled one first.
  const pair = tree.root
    .findAllByType(View)
    .find(
      (v) =>
        StyleSheet.flatten(v.props.style)?.flexDirection === 'row' &&
        v.findAllByType(Button).length === 2,
    )!;
  expect(pair.findAllByType(Button).map((b) => b.props.variant)).toEqual(['primary', 'outline']);
  // "تغيير" draws small; its touch area is 44 high.
  const slop = change().props.hitSlop;
  expect(
    StyleSheet.flatten(change().props.style({ pressed: false })).minHeight + slop.top + slop.bottom,
  ).toBe(44);
  await press(() => button(k('share')).props.onPress());
  expect(mockShare).toHaveBeenCalledWith(saved, k('shareTitle'));
  await press(() => button(k('open')).props.onPress());
  expect(mockOpen).toHaveBeenCalledWith(saved);
  // ✕ closes; the next export starts from nothing on screen.
  await press(() => tree.root.findByType(BottomSheet).props.onClose());
  expect(shown()).toBe(false);
});

test('Change asks for a folder and saves again there', async () => {
  mockExport.mockResolvedValueOnce(saved).mockResolvedValueOnce({ ...saved, folder: 'Nuqta' });
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  await press(() => change().props.onPress());
  await settle();
  expect(mockExport).toHaveBeenLastCalledWith('ar', expect.any(String), { pick: true });
  expect(texts()).toContain(kf('folder', 'Nuqta'));
});

test('an older build with no share sheet: no Share button; no app for Excel: a plain line, no Open', async () => {
  mockCanShare.mockReturnValue(false);
  mockCanOpen.mockResolvedValue(false);
  mockExport.mockResolvedValue(saved);
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  expect(buttons()).toEqual([]);
  expect(texts()).toContain(k('noOpener'));
});

test('leaving the folder picker shows nothing: back at Settings as it was', async () => {
  mockExport.mockResolvedValue({ status: 'canceled' });
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  expect(shown()).toBe(false);
  expect(exportRow().props.onPress).toBeDefined();
});

const DOCS = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments';

test('a failed save: another folder first, then Try again; no Back (X closes it)', async () => {
  mockExport
    .mockRejectedValueOnce(new SheetExportError('write_failed', undefined, 'Documents', DOCS))
    .mockResolvedValueOnce(saved);
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  expect(texts()).toEqual(
    expect.arrayContaining([
      k('failedTitle'),
      kf('notSavedIn', 'Documents'),
      k('retryHint'),
      expect.stringMatching(/^دفتر النقطة \u2066\d{4}-\d{2}-\d{2}\.xlsx\u2069$/),
    ]),
  );
  expect(texts()).not.toContain('رجوع');
  expect(icons()).toEqual(expect.arrayContaining(['dangerCircle', 'fileSheet']));
  expect(buttons()).toEqual([k('pickAnother'), k('retry')]);
  await press(() => button(k('pickAnother')).props.onPress());
  await settle();
  expect(mockExport).toHaveBeenLastCalledWith('ar', expect.any(String), { pick: true });
  expect(texts()).toContain(k('savedTitle'));
});

test('Try again saves in the same folder, no folder screen, through the three lines', async () => {
  mockExport
    .mockRejectedValueOnce(new SheetExportError('write_failed', undefined, 'Documents', DOCS))
    .mockResolvedValueOnce(saved);
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  await press(() => button(k('retry')).props.onPress());
  await settle(0);
  expect(mockExport).toHaveBeenLastCalledWith('ar', expect.any(String), {
    pick: false,
    into: DOCS,
  });
  expect(texts()).toContain(k('savingTitle'));
  await settle();
  expect(texts()).toContain(k('savedTitle'));
});

// Spec 016, finding 2: it said "Saving your notebook" with nothing being saved.
test('closing the folder screen from the failed sheet leaves the sheet as it was', async () => {
  let close!: (v: unknown) => void;
  mockExport
    .mockRejectedValueOnce(new SheetExportError('write_failed', undefined, 'Documents', DOCS))
    .mockReturnValueOnce(new Promise((r) => (close = r)))
    .mockResolvedValueOnce(saved);
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  const before = texts();
  await press(() => button(k('pickAnother')).props.onPress());
  await settle();
  // Under the folder screen too.
  expect(texts()).not.toContain(k('savingTitle'));
  await act(async () => close({ status: 'canceled' }));
  await settle();
  expect(texts()).toEqual(before);
  expect(buttons()).toEqual([k('pickAnother'), k('retry')]);
  // Its buttons still work, and so does ✕.
  await press(() => button(k('retry')).props.onPress());
  await settle();
  expect(mockExport).toHaveBeenLastCalledWith('ar', expect.any(String), {
    pick: false,
    into: DOCS,
  });
  expect(texts()).toContain(k('savedTitle'));
  await press(() => tree.root.findByType(BottomSheet).props.onClose());
  expect(shown()).toBe(false);
});

// Spec 016, finding 1: the remembered folder was gone, and the folder screen was closed.
test('a lost folder with no other picked: the failed sheet, which closes', async () => {
  mockExport.mockRejectedValueOnce(new SheetExportError('write_failed', undefined, 'Nuqta', null));
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  expect(texts()).toEqual(
    expect.arrayContaining([k('failedTitle'), kf('notSavedIn', 'Nuqta'), k('pickHint')]),
  );
  expect(buttons()).toEqual([k('pickAnother')]);
  await press(() => tree.root.findByType(BottomSheet).props.onClose());
  expect(shown()).toBe(false);
});

// Spec 016, finding 3.
test('a full phone: the failed sheet says so', async () => {
  mockExport.mockRejectedValueOnce(
    new SheetExportError('storage_full', undefined, 'Documents', DOCS),
  );
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  expect(texts()).toEqual(
    expect.arrayContaining([k('failedTitle'), kf('notSavedIn', 'Documents'), k('fullHint')]),
  );
  expect(buttons()).toEqual([k('pickAnother'), k('retry')]);
});

test('X closes the failed sheet to Settings', async () => {
  mockExport.mockRejectedValueOnce(
    new SheetExportError('write_failed', undefined, 'Documents', DOCS),
  );
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  await press(() => tree.root.findByType(BottomSheet).props.onClose());
  expect(shown()).toBe(false);
});

test('the folder screen itself failed: only another folder, with its own hint', async () => {
  mockExport.mockRejectedValueOnce(new SheetExportError('write_failed'));
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  expect(texts()).toEqual(expect.arrayContaining([k('notSavedHere'), k('pickHint')]));
  expect(buttons()).toEqual([k('pickAnother')]);
});

test('a failed read: one Try again; X closes', async () => {
  mockExport
    .mockRejectedValueOnce(new SheetExportError('read_failed'))
    .mockResolvedValueOnce(saved);
  await open();
  await press(() => exportRow().props.onPress());
  await settle();
  expect(texts()).toEqual(expect.arrayContaining([k('notRead'), k('readHint')]));
  expect(buttons()).toEqual([k('retry')]);
  await press(() => button(k('retry')).props.onPress());
  await settle();
  expect(mockExport).toHaveBeenLastCalledWith('ar', expect.any(String), { pick: false });
  expect(texts()).toContain(k('savedTitle'));
});

test('English', async () => {
  await AsyncStorage.setItem('nuqta.language', 'en');
  await i18n.changeLanguage('en');
  mockExport.mockResolvedValue(saved);
  await open();
  expect(exportRow().props.label).toBe('Export to a sheet');
  await press(() => exportRow().props.onPress());
  await settle();
  expect(mockExport).toHaveBeenCalledWith('en', expect.any(String), { pick: false });
  expect(buttons()).toEqual(['Share', 'Open the file']);
  expect(texts()).toEqual(expect.arrayContaining([`${LRM}\u2068Documents\u2069 folder`, 'Change']));
});

// Zaki, Dec 25: the folder's name comes last (the left end in Arabic), whatever it holds.
test.each([
  ['ar', 'Nuqta (1)', `${RLM}فولدر \u2068Nuqta (1)\u2069`],
  ['ar', '2026', `${RLM}فولدر \u20682026\u2069`],
  ['ar', 'نقطة', `${RLM}فولدر \u2068نقطة\u2069`],
  ['en', 'نقطة', `${LRM}\u2068نقطة\u2069 folder`],
  ['en', 'Nuqta (1)', `${LRM}\u2068Nuqta (1)\u2069 folder`],
])(
  '%s, folder "%s": the name is kept whole and the line keeps the app\'s direction',
  async (lang, folder, line) => {
    if (lang === 'en') {
      await AsyncStorage.setItem('nuqta.language', 'en');
      await i18n.changeLanguage('en');
    }
    mockExport.mockResolvedValue({ ...saved, folder });
    await open();
    await press(() => exportRow().props.onPress());
    await settle();
    expect(texts()).toContain(line);
  },
);
