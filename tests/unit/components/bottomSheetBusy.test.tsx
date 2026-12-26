// Audit Dec 24, #32: a sheet closed while its delete was running hid the error when it failed.
import { Modal } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BottomSheet } from '@/components/BottomSheet';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer;
afterEach(() => act(async () => tree.unmount()));

const show = (onClose: () => void, loading: boolean) =>
  act(async () => {
    tree = create(
      <BottomSheet
        visible
        title="t"
        closeAccessibilityLabel="close"
        onClose={onClose}
        primaryAction={{ label: 'delete', onPress: jest.fn(), loading }}
      />,
    );
  });
/** Back, a tap outside, and ✕. */
const waysOut = () => [
  () => tree.root.findByType(Modal).props.onRequestClose(),
  ...[{ accessible: false }, { accessibilityLabel: 'close' }].map(
    (props) => () =>
      tree.root
        .findAllByProps(props)
        .find((n) => typeof n.props.onPress === 'function')!
        .props.onPress(),
  ),
];

test.each([
  [true, 0],
  [false, 3],
])('while its action runs (%s) the ways out close it %i times', async (loading, times) => {
  const onClose = jest.fn();
  await show(onClose, loading);
  await act(async () => waysOut().forEach((close) => close()));
  expect(onClose).toHaveBeenCalledTimes(times);
});
