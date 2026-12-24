import { View } from 'react-native';

import { createStyles, useColors, useElevationScheme } from '@/theme/tokens';

import { TransactionRow, type TransactionRowProps } from './TransactionRow';

/**
 * A transaction in its own card: the history of Person and Occasion details. In dark mode one plain
 * colour, the middle of the gradient every row used to draw for itself (audit Dec 24, #35).
 */
export function TransactionCard(props: TransactionRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  return (
    <View
      style={[
        styles.shell,
        {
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
            borderWidth: isDark ? 1 : 0,
            borderColor: isDark ? 'rgba(255, 255, 255, 0.045)' : 'transparent',
            backgroundColor: isDark ? '#131C27' : colors.surface,
          },
        ]}
      >
        <TransactionRow {...props} />
      </View>
    </View>
  );
}

const useStyles = createStyles(() => ({
  shell: {
    marginTop: 12,
    marginHorizontal: 16,
    borderRadius: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
}));
