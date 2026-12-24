import type { Ref } from 'react';
import { Pressable, StyleSheet, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarClearance } from './BottomNavigation';
import { FabHalo } from './FabHalo';
import { Icon } from './Icon';
import { componentSize, elevation, radius, spacing, useElevationScheme } from '@/theme/tokens';

export const FAB_SIZE = 56;
const SIZE = FAB_SIZE;
const OFFSET = spacing.space4;
const FAB_COLORS = {
  light: { background: '#101827', plus: '#FFFFFF' },
  dark: { background: '#F5F7FA', plus: '#101827' },
} as const;

/**
 * Bottom padding of every scrolling screen that shows the FAB: its offset + size + an 8dp gap, so
 * the last content stops just above the FAB and is never covered by it. On a tab screen add
 * `useTabBarClearance()` (the floating bar under the FAB), as `useFabClearance` does.
 */
export const FAB_CLEARANCE = OFFSET + SIZE + spacing.space2;

/** Bottom padding of a tab screen that shows the FAB: the floating tab bar plus `FAB_CLEARANCE`. */
export function useFabClearance(): number {
  return useTabBarClearance() + FAB_CLEARANCE;
}

/**
 * The one floating add button, on every screen that has one (owner, 2026-12-12): 56dp circle, navy
 * with a white plus in light and inverted in dark, no border, the cards' shadow. It sits 16dp from
 * the content's end edge (right in English, left in Arabic) and 16dp above the floating tab bar;
 * `aboveAction` (details screens, no tab bar) puts it 16dp above the bottom action button instead.
 */
export function Fab({
  accessibilityLabel,
  onPress,
  aboveAction = false,
  halo = false,
  ref,
}: {
  accessibilityLabel: string;
  onPress: () => void;
  aboveAction?: boolean;
  /** Rings around the button, for an empty list's first add. Not with `aboveAction`. */
  halo?: boolean;
  /** Coach-mark target (Home tour). */
  ref?: Ref<ViewInstance>;
}) {
  const insets = useSafeAreaInsets();
  const tabBarClearance = useTabBarClearance();
  const scheme = useElevationScheme();
  const { background, plus } = FAB_COLORS[scheme];
  const button = (
    <Pressable
      ref={ref}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.fab,
        elevation.elevation1[scheme],
        { backgroundColor: background, bottom: tabBarClearance + OFFSET },
        aboveAction && {
          bottom: insets.bottom + spacing.space4 + componentSize.buttonHeight + OFFSET,
        },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="plus" color={plus} />
    </Pressable>
  );
  return (
    <>
      {halo ? (
        <FabHalo size={SIZE} offset={OFFSET} bottom={tabBarClearance + OFFSET} color={background} />
      ) : null}
      {button}
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    end: OFFSET,
    width: SIZE,
    height: SIZE,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
