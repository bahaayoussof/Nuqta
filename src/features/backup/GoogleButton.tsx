import { Pressable, Text, View } from 'react-native';

import { BUTTON_LOADER, NuqtaLoader } from '@/components/ui/NuqtaLoader';
import { GoogleLogo } from '@/features/backup/GoogleLogo';
import {
  componentSize,
  createStyles,
  elevation,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';
import { DIMMED, fade } from '@/theme/fade';

// Google's own button colours (brand guidelines): white surface, dark label, in both themes.
const GOOGLE_SURFACE = '#FFFFFF';
const GOOGLE_TEXT = '#0F172A';

/** The "with Google" action: Google's logo on its white surface. */
export function GoogleButton({
  label,
  onPress,
  busy = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const isLight = useElevationScheme() === 'light';
  const off = busy || disabled;
  const border = isLight ? colors.borderStrong : colors.borderDefault;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      style={({ pressed }) => [
        styles.button,
        // No shadow under a see-through fill: Android would draw it through the button.
        isLight && !busy && elevation.elevation1.light,
        {
          borderWidth: isLight ? 1 : hairlineWidth,
          // While busy only the white and its border dim: the loader stays at full colour.
          borderColor: busy ? fade(border) : border,
          backgroundColor: busy ? fade(GOOGLE_SURFACE) : GOOGLE_SURFACE,
          opacity: disabled && !busy ? DIMMED : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !off ? 0.98 : 1 }],
        },
      ]}
    >
      {busy ? (
        <NuqtaLoader size={BUTTON_LOADER} color={GOOGLE_TEXT} />
      ) : (
        <View style={styles.content}>
          <GoogleLogo size={20} />
          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.label}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  button: {
    width: '100%',
    height: componentSize.buttonHeight,
    borderRadius: radius.md,
    backgroundColor: GOOGLE_SURFACE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space2,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
    color: GOOGLE_TEXT,
    textAlign: 'center',
  },
}));
