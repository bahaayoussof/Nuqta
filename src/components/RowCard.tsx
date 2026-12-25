import type { ReactNode } from 'react';
import { View } from 'react-native';

import { createStyles, useColors, useElevationScheme } from '@/theme/tokens';

/**
 * One row in a card of its own on the page: a transaction in Person and Occasion details, the sync
 * card of the Account screen. In dark mode one plain colour, the middle of the gradient every
 * transaction row used to draw for itself (audit Dec 24, #35).
 */
export function RowCard({
  children,
  borderRadius = 20,
  testID,
}: {
  children: ReactNode;
  borderRadius?: number;
  testID?: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  return (
    <View
      testID={testID}
      style={[
        styles.shell,
        {
          borderRadius,
          boxShadow: isDark
            ? '0 10px 24px rgba(0, 0, 0, 0.32)'
            : '0 4px 12px rgba(15, 23, 42, 0.06)',
        },
      ]}
    >
      <View
        style={[
          styles.card,
          {
            borderRadius,
            borderWidth: isDark ? 1 : 0,
            borderColor: isDark ? 'rgba(255, 255, 255, 0.045)' : 'transparent',
            backgroundColor: isDark ? '#131C27' : colors.surface,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const useStyles = createStyles(() => ({
  shell: {
    marginTop: 12,
    marginHorizontal: 16,
  },
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
}));
