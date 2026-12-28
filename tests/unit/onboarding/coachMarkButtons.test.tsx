// The last step has "Done" alone: "Skip" there would do the same thing (Zaki, Dec 28).
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import { CoachMark } from '@/features/onboarding/CoachMark';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

test('"Skip" shows on every step but the last', () => {
  jest.useFakeTimers();
  const step = { target: { current: null }, title: 't', body: 'b' };
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<CoachMark steps={[step, step]} onFinish={() => {}} />);
  });
  const buttons = () => tree.root.findAllByType(Button).map((n) => n.props.label);
  expect(buttons()).toEqual(['تخطي', 'التالي']);
  act(() => tree.root.findAllByType(Button)[1].props.onPress());
  expect(buttons()).toEqual(['تم']);
  act(() => tree.unmount());
  jest.useRealTimers();
});
