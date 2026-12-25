import { Pressable } from 'react-native';

import { createStyles, icon, spacing, useColors, useElevationScheme } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';

/** The round header button of Person and Occasion details (back, edit, call). */
export function HeaderCircleButton({
  icon: iconName,
  accessibilityLabel,
  onPress,
}: {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={spacing.space1}
      style={({ pressed }) => [
        styles.circle,
        {
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.045)' : colors.surface,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault,
          opacity: pressed ? (isDark ? 0.75 : 0.85) : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <Icon
        name={iconName}
        size={icon.size - spacing.space1}
        color={isDark ? '#F4F7FB' : colors.textPrimary}
      />
    </Pressable>
  );
}

const useStyles = createStyles(() => ({
  circle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
