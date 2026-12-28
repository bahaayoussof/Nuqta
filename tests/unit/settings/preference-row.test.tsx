import { Text, View } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { PreferenceRow } from '@/features/settings/PreferenceRow';

const renderRow = (label = 'Appearance') => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <PreferenceRow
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
  // Order in PreferenceRow: inner, label, control
  const inner = hostWithOnLayout[0];
  const label = hostWithOnLayout[1];
  const control = hostWithOnLayout[2];
  return { inner, label, control };
};

afterEach(async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

describe('PreferenceRow', () => {
  test('stays inline when label + control fit within inner width', () => {
    const tree = renderRow('المظهر');
    const { inner, label, control } = findLayoutNodes(tree);

    layout(inner, 340);
    layout(label, 50);
    layout(control, 150);

    // 50 + 8 + 150 = 208 <= 340 -> inline
    expect(findLayoutNodes(tree).control.props.style).toEqual({ flexShrink: 0 });
  });

  test('stacks when label + control exceed inner width, aligning control to opposite edge', () => {
    const tree = renderRow('Appearance');
    const { inner, label, control } = findLayoutNodes(tree);

    layout(inner, 280);
    layout(label, 90);
    layout(control, 190);

    // 90 + 8 + 190 = 288 > 280 -> stacked, control aligned to flex-end (not stretched)
    const stackedControl = findLayoutNodes(tree).control;
    expect(stackedControl.props.style).toEqual({ flexShrink: 0, alignSelf: 'flex-end' });
    expect(findLayoutNodes(tree).label.props.numberOfLines).toBe(2);
  });

  // Appearance in English on Zaki's phone (360 dp wide, 296 inside the card): label 79, control 166.
  test.each([
    [360, 1, true],
    [412, 1.3, true],
    [360, 1.3, false],
    // With no icon beside the label it fits here too.
    [320, 1, true],
  ])('a %i dp screen at font scale %f: on one line is %s', (screen, fontScale, oneLine) => {
    const tree = renderRow();
    const { inner, label, control } = findLayoutNodes(tree);
    layout(inner, screen - 64);
    layout(label, 79 * fontScale);
    layout(control, 64 + 102 * fontScale);
    const { alignSelf } = findLayoutNodes(tree).control.props.style;
    expect(alignSelf === undefined).toBe(oneLine);
  });

  test('returns to inline if new measurements fit (e.g. after switching language)', () => {
    const tree = renderRow('Appearance');
    let nodes = findLayoutNodes(tree);
    layout(nodes.inner, 280);
    layout(nodes.label, 90);
    layout(nodes.control, 190);
    expect(findLayoutNodes(tree).control.props.style).toEqual({
      flexShrink: 0,
      alignSelf: 'flex-end',
    });

    nodes = findLayoutNodes(tree);
    layout(nodes.label, 50);
    layout(nodes.control, 140);
    // 50 + 8 + 140 = 198 <= 280 -> back to inline
    expect(findLayoutNodes(tree).control.props.style).toEqual({ flexShrink: 0 });
  });
});
