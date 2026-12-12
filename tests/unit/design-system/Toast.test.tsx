import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  type GestureResponderEvent,
  type PanResponderGestureState,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { hideToasts, Toast, ToastOverlay } from '@/design-system/Toast';
import '@/i18n';

const mounted: ReactTestRenderer[] = [];

afterEach(() => {
  act(() => mounted.splice(0).forEach((t) => t.unmount()));
  jest.restoreAllMocks();
});

function renderToast(props: React.ComponentProps<typeof Toast>) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Toast {...props} />);
  });
  mounted.push(tree);
  return tree;
}

test('renders all four variants with the message only and hides when visible=false', () => {
  const hidden = renderToast({ visible: false, message: 'Hidden' });
  expect(hidden.toJSON()).toBeNull();

  for (const variant of ['success', 'error', 'warning', 'info'] as const) {
    const tree = renderToast({ visible: true, variant, message: `Body ${variant}` });
    const alert = tree.root.find((n) => n.props?.accessibilityRole === 'alert');
    expect(alert.props.accessibilityActions).toEqual([{ name: 'dismiss', label: 'إغلاق' }]);
    expect(tree.root.findAllByType(Text).map((n) => n.props.children)).toEqual([`Body ${variant}`]);
  }
});

test('dismisses on horizontal swipe in either direction and resets when shown again', () => {
  let capturedCallbacks: Parameters<typeof PanResponder.create>[0] | undefined;
  const origCreate = PanResponder.create;
  jest.spyOn(PanResponder, 'create').mockImplementation((callbacks) => {
    capturedCallbacks = callbacks;
    return origCreate(callbacks);
  });
  jest.spyOn(Animated, 'timing').mockImplementation(
    () =>
      ({
        start: (cb?: (result: { finished: boolean }) => void) => cb?.({ finished: true }),
        stop: jest.fn(),
        reset: jest.fn(),
      }) as unknown as Animated.CompositeAnimation,
  );
  jest.spyOn(Animated, 'spring').mockImplementation(
    () =>
      ({
        start: (cb?: (result: { finished: boolean }) => void) => cb?.({ finished: true }),
        stop: jest.fn(),
        reset: jest.fn(),
      }) as unknown as Animated.CompositeAnimation,
  );

  for (const dx of [120, -120]) {
    const onDismiss = jest.fn();
    const tree = renderToast({ visible: true, message: 'Saved', onDismiss });
    expect(tree.toJSON()).not.toBeNull();

    const gesture = (over: Partial<PanResponderGestureState>): PanResponderGestureState =>
      ({ dx: 0, dy: 0, vx: 0, vy: 0, ...over }) as PanResponderGestureState;
    const evt = {} as GestureResponderEvent;

    expect(capturedCallbacks?.onMoveShouldSetPanResponder?.(evt, gesture({ dx: 12, dy: 2 }))).toBe(
      true,
    );
    expect(capturedCallbacks?.onMoveShouldSetPanResponder?.(evt, gesture({ dx: 2, dy: 20 }))).toBe(
      false,
    );

    // Small drag below threshold does not dismiss
    act(() => {
      capturedCallbacks?.onPanResponderMove?.(evt, gesture({ dx: 20 }));
      capturedCallbacks?.onPanResponderRelease?.(evt, gesture({ dx: 20, vx: 0.1 }));
    });
    expect(onDismiss).not.toHaveBeenCalled();
    expect(tree.toJSON()).not.toBeNull();

    // Swipe past threshold dismisses in that direction
    act(() => {
      capturedCallbacks?.onPanResponderMove?.(evt, gesture({ dx }));
      capturedCallbacks?.onPanResponderRelease?.(evt, gesture({ dx, vx: dx > 0 ? 0.8 : -0.8 }));
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(tree.toJSON()).toBeNull();

    // Toggling visible false -> true resets dismissed state
    act(() => tree.update(<Toast visible={false} message="Saved" onDismiss={onDismiss} />));
    act(() => tree.update(<Toast visible={true} message="Saved" onDismiss={onDismiss} />));
    expect(tree.toJSON()).not.toBeNull();
  }
});

test('dismisses via accessibility dismiss action', () => {
  const onDismiss = jest.fn();
  const tree = renderToast({ visible: true, message: 'Saved', onDismiss });
  const alert = tree.root.find((n) => n.props?.accessibilityRole === 'alert');

  act(() => {
    alert.props.onAccessibilityAction({ nativeEvent: { actionName: 'dismiss' } });
  });

  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(tree.toJSON()).toBeNull();
});

test('a scroll hides it for good; only the next show brings it back', () => {
  const tree = renderToast({ visible: true, message: 'Saved' });
  act(() => hideToasts());
  expect(tree.toJSON()).toBeNull();

  // Still visible for the caller, re-rendered, scrolled again: stays hidden.
  act(() => tree.update(<Toast visible message="Saved" />));
  act(() => hideToasts());
  expect(tree.toJSON()).toBeNull();

  act(() => tree.update(<Toast visible={false} message="Saved" />));
  act(() => tree.update(<Toast visible message="Saved" />));
  expect(tree.toJSON()).not.toBeNull();
});

test('the overlay takes no layout space and lets touches through around the toast', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <ToastOverlay>
        <Toast visible message="Saved" />
      </ToastOverlay>,
    );
  });
  mounted.push(tree);
  const root = tree.toJSON() as { props: { style: object; pointerEvents: string } };
  expect(StyleSheet.flatten(root.props.style)).toMatchObject({ position: 'absolute' });
  expect(root.props.pointerEvents).toBe('box-none');
});
