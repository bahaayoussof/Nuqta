// What waits for Home at launch still runs when the app opens somewhere else.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { HOME_WAIT_MS, useAfterHome, useHomeShown } from '@/features/startup/afterHome';

const seen = jest.fn();
function Probe() {
  seen(useAfterHome());
  return null;
}

let tree: ReactTestRenderer;
beforeEach(() => {
  jest.useFakeTimers();
  useHomeShown.setState({ shown: false });
  act(() => void (tree = create(<Probe />)));
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('without Home, after the wait', () => {
  act(() => void jest.advanceTimersByTime(HOME_WAIT_MS - 1));
  expect(seen).toHaveBeenLastCalledWith(false);
  // Two steps: the wait ends, then the free moment comes.
  act(() => void jest.advanceTimersByTime(1));
  act(() => void jest.runOnlyPendingTimers());
  expect(seen).toHaveBeenLastCalledWith(true);
});
