import { Pressable, StyleSheet } from 'react-native';

import { Icon, type IconName } from './Icon';
import { elevation, radius, spacing, useColors, useElevationScheme } from './tokens';

const SIZE = 56;

/** Bottom padding a scrolling list needs so the FAB never covers its last row. */
export const FAB_CLEARANCE = SIZE + spacing.space4 * 2;

/**
 * Floating add button of a tab screen (owner, 2026-12-10): 56dp circle, 16dp from the content
 * edge (`end`: left in Arabic) and 16dp above the tab bar. Primary colours, like the header button
 * it replaces (navy with white in light; inverted in dark so it stays visible). The icon and the
 * label say what it will do.
 */
export function Fab({
  icon: iconName,
  accessibilityLabel,
  onPress,
}: {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.fab,
        shadow,
        { backgroundColor: pressed ? colors.primaryPressed : colors.primary },
      ]}
    >
      <Icon name={iconName} color={colors.primaryText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    bottom: spacing.space4,
    end: spacing.space4,
    width: SIZE,
    height: SIZE,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default Fab;
