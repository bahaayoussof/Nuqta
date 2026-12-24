// Zaki, Dec 24: no card in a card. The receipt is the edit sheet's card, on the sheet itself.
import * as RN from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Stop } from 'react-native-svg';

import { Card } from '@/components/Card';
import { ReceiptCard } from '@/components/ReceiptCard';
import { EditItemSheet } from '@/features/sheetImport/EditItemSheet';
import type { ImportItem } from '@/features/sheetImport/plan';
import { colorsDark, colorsLight } from '@/theme/tokens';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const item: ImportItem = {
  id: '1',
  line: 2,
  name: 'أحمد',
  direction: 'RECEIVED',
  amountMinor: 50000,
  amountProblem: null,
  amountText: '500',
  date: '2026-01-05',
  note: '',
  included: true,
};

let tree: ReactTestRenderer;
afterEach(async () => {
  await act(async () => tree.unmount());
  jest.restoreAllMocks();
});

test.each([
  ['light', colorsLight.sheetCard],
  ['dark', colorsDark.sheetCard],
] as const)(
  '%s: the receipt has the sheet card colour and no card around it',
  async (scheme, fill) => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue(scheme);
    await act(async () => {
      tree = create(<EditItemSheet item={item} onClose={jest.fn()} onSave={jest.fn()} />);
    });
    expect(tree.root.findAllByType(Card)).toEqual([]);
    const receipt = tree.root.findByType(ReceiptCard);
    await act(async () =>
      receipt
        .findAll((n) => typeof n.props.onLayout === 'function')[0]
        .props.onLayout({ nativeEvent: { layout: { width: 354, height: 400 } } }),
    );
    expect(receipt.findAllByType(Stop).map((n) => n.props.stopColor)).toEqual([fill, fill]);
  },
);
