import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { Icon } from '@/components/Icon';
import { createStyles, spacing, useColors } from '@/theme/tokens';

/**
 * "Another or new account", the quiet line under the Google button: Google's sheet shows only the
 * accounts already on the phone, so this opens Google's list, which can also add one (Zaki, Dec 26).
 */
export function OtherAccountButton({
  onPress,
  disabled = false,
}: {
  onPress: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  return (
    <Pressable
      testID="other-account"
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.line, { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}
    >
      <Icon name="userPlus" size={18} color={colors.textPrimary} />
      <Text style={[styles.label, { color: colors.textPrimary }]}>{t('backup:otherAccount')}</Text>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  line: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    minHeight: 48,
    paddingHorizontal: spacing.space4,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: t.typography.bodyStrong.fontWeight,
    flexShrink: 1,
  },
}));
