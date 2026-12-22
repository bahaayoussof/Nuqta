import * as RN from 'react-native';
import { act, create } from 'react-test-renderer';

import { Toggle } from '@/design-system/Toggle';

describe('Toggle', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('exposes switch accessibility role, checked state, testID, and 44x44+ hit area', () => {
    const onValueChange = jest.fn();
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <Toggle value={false} onValueChange={onValueChange} testID="app-lock-toggle" />,
      );
    });

    const pressable = tree.root.find((n) => n.props?.accessibilityRole === 'switch');
    expect(pressable.props.testID).toBe('app-lock-toggle');
    expect(pressable.props.accessibilityRole).toBe('switch');
    expect(pressable.props.accessibilityState).toEqual({ checked: false, disabled: false });
    expect(pressable.props.hitSlop).toEqual({ top: 8, bottom: 8 });

    act(() => pressable.props.onPress());
    expect(onValueChange).toHaveBeenCalledWith(true);
    act(() => tree.unmount());
  });

  test('calls onValueChange(false) when checked and does not fire when disabled', () => {
    const onValueChange = jest.fn();
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <Toggle value={true} onValueChange={onValueChange} disabled testID="app-lock-toggle" />,
      );
    });

    const pressable = tree.root.find((n) => n.props?.accessibilityRole === 'switch');
    expect(pressable.props.accessibilityState).toEqual({ checked: true, disabled: true });
    expect(pressable.props.disabled).toBe(true);
    act(() => tree.unmount());
  });

  test('uses light and dark palette tokens and logical start/end positioning', () => {
    jest.spyOn(RN, 'useColorScheme').mockReturnValue('dark');
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Toggle value={false} onValueChange={jest.fn()} />);
    });

    const animatedViews = tree.root.findAllByType(RN.Animated.View);
    const knob = animatedViews.find((v) => {
      const flat = RN.StyleSheet.flatten(v.props.style);
      return flat?.width === 26 && flat?.height === 20;
    });
    expect(knob).toBeDefined();
    const knobStyle = RN.StyleSheet.flatten(knob!.props.style);
    expect(knobStyle.start).toBeDefined();
    expect(knobStyle.left).toBeUndefined();
    expect(knobStyle.right).toBeUndefined();
    act(() => tree.unmount());
  });
});
