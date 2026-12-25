// Settings → "دفتر النقطة في شيت" (Zaki, Dec 25, version 2 of export-flow.png): one small sheet
// with Import and Export; Export saves straight away and the same sheet says where the file went,
// with Share and Open side by side; a failed save offers another folder and Back side by side.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import { SettingsRow } from '@/components/SettingsRow';
import { NotebookSheet } from '@/features/sheetExport/NotebookSheet';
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
    readExportData: () => mockRead(),
    exportNotebook: (...a: unknown[]) => mockExport(...a),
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

let tree: ReactTestRenderer;
let qc: QueryClient;
const onImport = jest.fn();
const onClose = jest.fn();

beforeEach(async () => {
  await AsyncStorage.setItem('nuqta.language', 'ar');
  await i18n.changeLanguage('ar');
  [mockExport, mockShare, mockOpen, mockCanOpen, mockCanShare, mockRead, onImport, onClose].forEach(
    (m) => m.mockReset(),
  );
  mockRead.mockResolvedValue({ persons: [{}, {}], transactions: [{}] });
  mockCanShare.mockReturnValue(true);
  mockCanOpen.mockResolvedValue(true);
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
});
afterEach(async () => {
  await act(async () => tree.unmount());
  qc.clear();
  await i18n.changeLanguage('ar');
});

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));
async function open() {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <NotebookSheet visible onClose={onClose} onImport={onImport} />
      </QueryClientProvider>,
    );
  });
  await settle();
}
const texts = () => tree.root.findAllByType(Text).map((n) => String(n.props.children));
const row = (label: string) =>
  tree.root.findAllByType(SettingsRow).find((r) => r.props.label === label)!;
const buttons = () => tree.root.findAllByType(Button).map((b) => b.props.label as string);
const button = (label: string) =>
  tree.root.findAllByType(Button).find((b) => b.props.label === label)!;
const press = (fn: () => unknown) => act(async () => void (await fn()));

test('two rows: import opens the import screen, export says what the file holds', async () => {
  await open();
  expect(texts()).toEqual(
    expect.arrayContaining([
      k('title'),
      k('import'),
      k('importCaption'),
      k('export'),
      k('exportCaption'),
    ]),
  );
  await press(() => row(k('import')).props.onPress());
  expect(onImport).toHaveBeenCalled();
  expect(mockExport).not.toHaveBeenCalled();
});

test('an empty notebook: export says so and can’t be pressed', async () => {
  mockRead.mockResolvedValue({ persons: [], transactions: [] });
  await open();
  expect(row(k('export')).props.caption).toBe(k('exportEmpty'));
  expect(row(k('export')).props.onPress).toBeUndefined();
});

test('export saves at once; Share and Open sit side by side, Done and Change folder quieter', async () => {
  mockExport.mockResolvedValue(saved);
  await open();
  await press(() => row(k('export')).props.onPress());
  await settle();
  expect(mockExport).toHaveBeenCalledWith('ar', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), {
    pick: false,
  });
  expect(texts()).toEqual(
    expect.arrayContaining([k('savedTitle'), k('savedIn', { folder: 'Documents' })]),
  );
  expect(row(saved.fileName)).toBeTruthy();
  expect(row(k('changeFolder')).props.onPress).toBeDefined();
  expect(buttons()).toEqual([k('share'), k('open'), k('done')]);
  // Share and Open: one row, each half of it.
  const pair = tree.root
    .findAllByType(View)
    .find(
      (v) =>
        StyleSheet.flatten(v.props.style)?.flexDirection === 'row' &&
        v.findAllByType(Button).length === 2,
    )!;
  expect(pair.findAllByType(Button).map((b) => b.props.variant)).toEqual(['primary', 'outline']);
  await press(() => button(k('share')).props.onPress());
  expect(mockShare).toHaveBeenCalledWith(saved, k('shareTitle'));
  await press(() => button(k('open')).props.onPress());
  expect(mockOpen).toHaveBeenCalledWith(saved);
  await press(() => button(k('done')).props.onPress());
  expect(onClose).toHaveBeenCalled();
});

test('Change folder asks for a folder and saves again there', async () => {
  mockExport.mockResolvedValueOnce(saved).mockResolvedValueOnce({ ...saved, folder: 'Nuqta' });
  await open();
  await press(() => row(k('export')).props.onPress());
  await settle();
  await press(() => row(k('changeFolder')).props.onPress());
  await settle();
  expect(mockExport).toHaveBeenLastCalledWith('ar', expect.any(String), { pick: true });
  expect(texts()).toContain(k('savedIn', { folder: 'Nuqta' }));
});

test('an older build with no share sheet: no Share button; no app for Excel: a plain line, no Open', async () => {
  mockCanShare.mockReturnValue(false);
  mockCanOpen.mockResolvedValue(false);
  mockExport.mockResolvedValue(saved);
  await open();
  await press(() => row(k('export')).props.onPress());
  await settle();
  expect(buttons()).toEqual([k('done')]);
  expect(texts()).toContain(k('noOpener'));
});

test('closing the folder picker leaves the two rows as they were', async () => {
  mockExport.mockResolvedValue({ status: 'canceled' });
  await open();
  await press(() => row(k('export')).props.onPress());
  await settle();
  expect(texts()).toContain(k('title'));
  expect(texts()).not.toContain(k('failedTitle'));
});

test('a failed save: another folder and Back side by side; another folder asks for one', async () => {
  mockExport
    .mockRejectedValueOnce(new SheetExportError('write_failed'))
    .mockResolvedValueOnce(saved);
  await open();
  await press(() => row(k('export')).props.onPress());
  await settle();
  expect(texts()).toEqual(expect.arrayContaining([k('failedTitle'), k('writeFailed')]));
  expect(buttons()).toEqual([k('back'), k('pickAnother')]);
  await press(() => button(k('pickAnother')).props.onPress());
  await settle();
  expect(mockExport).toHaveBeenLastCalledWith('ar', expect.any(String), { pick: true });
  expect(texts()).toContain(k('savedTitle'));
});

test('English', async () => {
  await AsyncStorage.setItem('nuqta.language', 'en');
  await i18n.changeLanguage('en');
  mockExport.mockResolvedValue(saved);
  await open();
  expect(texts()).toContain('Your notebook as a sheet');
  await press(() => row('Export your notebook').props.onPress());
  await settle();
  expect(mockExport).toHaveBeenCalledWith('en', expect.any(String), { pick: false });
  expect(buttons()).toEqual(['Share', 'Open the file', 'Done']);
});
