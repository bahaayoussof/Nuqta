import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { createStyles, useColors, useElevationScheme } from '@/design-system/tokens';

/**
 * Shared legal consent line with tappable Terms and Privacy Policy links, reused by Welcome
 * and Sign Up so styles and link targets stay in one place.
 */
export function LegalLine() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const isLight = useElevationScheme() === 'light';
  const router = useRouter();

  const textColor = isLight ? colors.textSecondary : colors.textMuted;
  const linkColor = isLight ? colors.textPrimary : colors.textSecondary;

  return (
    <Text style={[styles.line, { color: textColor }]}>
      {t('welcome.legal.prefix')}
      <Text
        accessibilityRole="link"
        style={[styles.link, { color: linkColor }]}
        onPress={() => router.push('/(auth)/terms')}
      >
        {t('welcome.legal.terms')}
      </Text>
      {t('welcome.legal.and')}
      <Text
        accessibilityRole="link"
        style={[styles.link, { color: linkColor }]}
        onPress={() => router.push('/(auth)/privacy')}
      >
        {t('welcome.legal.privacy')}
      </Text>
    </Text>
  );
}

const useStyles = createStyles((t) => ({
  line: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    textAlign: 'center',
  },
  link: {
    textDecorationLine: 'underline',
  },
}));
