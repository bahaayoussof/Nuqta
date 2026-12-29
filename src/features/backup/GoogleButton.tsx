import { Pressable, Text, View } from 'react-native';

import { NuqtaLoader } from '@/components/ui/NuqtaLoader';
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
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      style={({ pressed }) => [
        styles.button,
        isLight && elevation.elevation1.light,
        {
          borderWidth: isLight ? 1 : hairlineWidth,
          borderColor: isLight ? colors.borderStrong : colors.borderDefault,
          opacity: off ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !off ? 0.98 : 1 }],
        },
      ]}
    >
      {busy ? (
        <NuqtaLoader color={GOOGLE_TEXT} />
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
