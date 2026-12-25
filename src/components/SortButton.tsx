import { useTranslation } from 'react-i18next';
import { type Insets, Pressable } from 'react-native';

import { createStyles, useColors, useElevationScheme } from '@/theme/tokens';

import { Icon } from './Icon';

/** The small buttons at the end of a list's title row (Zaki, Dec 25): a bit larger than its count badge. */
export const LIST_BUTTON = { size: 32, icon: 16, radius: 10, gap: 8 } as const;

const TOUCH = 44;

/**
 * What makes such a button 44 to touch. Beside another one, at its `neighbour` side, it takes half
 * of the gap there and the rest on its free side, so the two never cover each other.
 */
export function listButtonSlop(neighbour: 'start' | 'end' | null, rtl: boolean): Insets {
  const slop = TOUCH - LIST_BUTTON.size;
  const near = neighbour ? LIST_BUTTON.gap / 2 : slop / 2;
  const nearLeft = (neighbour === 'start') !== rtl;
  return {
    top: slop / 2,
    bottom: slop / 2,
    left: nearLeft ? near : slop - near,
    right: nearLeft ? slop - near : near,
  };
}

/** The colours of the small buttons. */
export function useListButtonColors() {
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  return {
    background: isDark ? 'rgba(255, 255, 255, 0.045)' : colors.surface,
    border: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault,
    icon: isDark ? '#F4F7FB' : colors.textPrimary,
  };
}

export interface SortButtonProps {
  order: 'newest' | 'oldest';
  onPress: () => void;
  accessibilityLabel: string;
  /** Another button sits before it. */
  besideAnother?: boolean;
}

/** Newest or oldest first, at the end of the transactions' title on a person's and occasion's page. */
export function SortButton({
  order,
  onPress,
  accessibilityLabel,
  besideAnother = false,
}: SortButtonProps) {
  const styles = useStyles();
  const look = useListButtonColors();
  const { i18n } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={listButtonSlop(besideAnother ? 'start' : null, i18n.dir() === 'rtl')}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: look.background,
          borderColor: look.border,
          opacity: pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <Icon
        name={order === 'newest' ? 'arrowDown' : 'arrowUp'}
        size={LIST_BUTTON.icon}
        color={look.icon}
      />
    </Pressable>
  );
}

const useStyles = createStyles(() => ({
  button: {
    width: LIST_BUTTON.size,
    height: LIST_BUTTON.size,
    borderRadius: LIST_BUTTON.radius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
