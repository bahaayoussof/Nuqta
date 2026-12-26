import { Pressable, View } from 'react-native';

import { createStyles, radius, useColors } from '@/theme/tokens';

export interface ToggleProps {
  value: boolean;
  onChange: (next: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}

/**
 * An on/off switch (1.2.0, Settings' notifications row): a 44 × 26 track, the app's primary colour
 * when on. The knob sits at the row's end when on, so it moves left in Arabic, as Android's own do.
 */
export function Toggle({ value, onChange, accessibilityLabel, disabled = false }: ToggleProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onChange(!value)}
      style={[
        styles.track,
        { backgroundColor: value ? colors.primary : colors.borderStrong },
        value ? styles.on : styles.off,
        disabled && styles.disabled,
      ]}
    >
      <View style={[styles.knob, { backgroundColor: value ? colors.primaryText : '#FFFFFF' }]} />
    </Pressable>
  );
}

const useStyles = createStyles(() => ({
  track: {
    width: 44,
    height: 26,
    borderRadius: radius.full,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
  },
  on: { justifyContent: 'flex-end' },
  off: { justifyContent: 'flex-start' },
  knob: { width: 20, height: 20, borderRadius: radius.full },
  disabled: { opacity: 0.5 },
}));
