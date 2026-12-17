import * as ReactNative from 'react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { AppHeader } from '@/design-system/AppHeader';
import { TransactionHeader } from '@/design-system/ReceiptCard';
import { colorsDark, colorsLight } from '@/design-system/palette';
import { hairlineWidth, headerDivider } from '@/design-system/tokens';
import '@/i18n';

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

const render = async (el: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<SafeAreaProvider initialMetrics={INITIAL_METRICS}>{el}</SafeAreaProvider>);
  });
  return tree;
};

describe('headerDivider token and header components', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('defines 1px hairline divider tokens using the theme divider colour with no shadow', () => {
    expect(headerDivider.light).toEqual({
      borderBottomWidth: hairlineWidth,
      borderBottomColor: colorsLight.divider,
    });
    expect(headerDivider.dark).toEqual({
      borderBottomWidth: hairlineWidth,
      borderBottomColor: colorsDark.divider,
    });
    expect(headerDivider.light).not.toHaveProperty('shadowOpacity');
    expect(headerDivider.light).not.toHaveProperty('elevation');
    expect(headerDivider.dark).not.toHaveProperty('shadowOpacity');
    expect(headerDivider.dark).not.toHaveProperty('elevation');
    expect(colorsLight.divider).not.toBe(colorsLight.background);
    expect(colorsDark.divider).not.toBe(colorsDark.background);
  });

  it.each(['light', 'dark'] as const)(
    'applies headerDivider to every AppHeader variant in %s theme',
    async (scheme) => {
      jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
      const expected = headerDivider[scheme];

      for (const variant of ['default', 'root', 'detail', 'form'] as const) {
        const tree = await render(
          <AppHeader variant={variant} title="Test Header" onBack={() => {}} onClose={() => {}} />,
        );
        const rootView = tree.root.findAll((n) => n.type === 'View')[0];
        const flat = StyleSheet.flatten(rootView.props.style);
        expect(flat.borderBottomWidth).toBe(expected.borderBottomWidth);
        expect(flat.borderBottomColor).toBe(expected.borderBottomColor);
        expect(flat.elevation).toBeUndefined();
      }
    },
  );

  it.each(['light', 'dark'] as const)(
    'applies headerDivider to TransactionHeader in %s theme',
    async (scheme) => {
      jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
      const expected = headerDivider[scheme];

      const tree = await render(
        <TransactionHeader
          title="Transaction"
          variant="back"
          onPress={() => {}}
          accessibilityLabel="Back"
        />,
      );
      const rootView = tree.root.findAll((n) => n.type === 'View')[0];
      const flat = StyleSheet.flatten(rootView.props.style);
      expect(flat.borderBottomWidth).toBe(expected.borderBottomWidth);
      expect(flat.borderBottomColor).toBe(expected.borderBottomColor);
      expect(flat.backgroundColor).toBe(
        scheme === 'dark' ? colorsDark.background : colorsLight.background,
      );
    },
  );
});
