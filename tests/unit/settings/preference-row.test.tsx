import { Text, View } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { PreferenceRow } from '@/features/settings/PreferenceRow';

const renderRow = (label = 'Appearance') => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <PreferenceRow
        icon="palette"
        label={label}
        control={
          <View testID="ctrl">
            <Text>System</Text>
          </View>
        }
      />,
    );
  });
  return tree;
};

const layout = (node: ReactTestInstance, width: number, height = 22) => {
  act(() => {
    node.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
  });
};

const findLayoutNodes = (tree: ReactTestRenderer) => {
  const hostWithOnLayout = tree.root.findAll(
    (n) => typeof n.type === 'string' && typeof n.props?.onLayout === 'function',
  );
  // Order in PreferenceRow: inner, icon, label, control
  const inner = hostWithOnLayout[0];
  const icon = hostWithOnLayout[1];
  const label = hostWithOnLayout[2];
  const control = hostWithOnLayout[3];
  return { inner, icon, label, control };
};

afterEach(async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

describe('PreferenceRow', () => {
  test('stays inline when icon + label + control fit within inner width', () => {
    const tree = renderRow('المظهر');
    const { inner, icon, label, control } = findLayoutNodes(tree);

    layout(inner, 340);
    layout(icon, 20);
    layout(label, 50);
    layout(control, 150);

    // 20 + 12 + 50 + 12 + 150 = 244 <= 340 -> inline
    expect(findLayoutNodes(tree).control.props.style).toEqual({ flexShrink: 0 });
  });

  test('stacks when icon + label + control exceed inner width, aligning control to opposite edge', () => {
    const tree = renderRow('Appearance');
    const { inner, icon, label, control } = findLayoutNodes(tree);

    layout(inner, 280);
    layout(icon, 20);
    layout(label, 90);
    layout(control, 180);

    // 20 + 12 + 90 + 12 + 180 = 314 > 280 -> stacked, control aligned to flex-end (not stretched)
    const stackedControl = findLayoutNodes(tree).control;
    expect(stackedControl.props.style).toEqual({ flexShrink: 0, alignSelf: 'flex-end' });
    expect(findLayoutNodes(tree).label.props.numberOfLines).toBe(2);
  });

  test('returns to inline if new measurements fit (e.g. after switching language)', () => {
    const tree = renderRow('Appearance');
    let nodes = findLayoutNodes(tree);
    layout(nodes.inner, 280);
    layout(nodes.icon, 20);
    layout(nodes.label, 90);
    layout(nodes.control, 180);
    expect(findLayoutNodes(tree).control.props.style).toEqual({
      flexShrink: 0,
      alignSelf: 'flex-end',
    });

    nodes = findLayoutNodes(tree);
    layout(nodes.label, 50);
    layout(nodes.control, 140);
    // 20 + 12 + 50 + 12 + 140 = 234 <= 280 -> back to inline
    expect(findLayoutNodes(tree).control.props.style).toEqual({ flexShrink: 0 });
  });
});
