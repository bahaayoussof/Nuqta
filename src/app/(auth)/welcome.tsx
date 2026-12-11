import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { GoogleLogo } from '@/design-system/GoogleLogo';
import { Toast } from '@/design-system/Toast';
import { Wordmark } from '@/design-system/Wordmark';
import {
  componentSize,
  createStyles,
  elevation,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/design-system/tokens';
import { useAuth } from '@/features/auth/useAuth';
import { useAccountDeletedNotice } from '@/features/auth/useDeleteAccount';
import { showLockedDataNotice } from '@/services/local/accountStore';

const GOOGLE_SURFACE = '#FFFFFF';
const GOOGLE_TEXT = '#0F172A';
const GOOGLE_ICON_SIZE = 20;

/**
 * Welcome / authentication entry (FR-021, DESIGN.md §37): centred SVG wordmark + value proposition
 * in the upper flex:1 area, and pinned action block above the safe area: Google sign-in, half-width
 * create-account / email sign-in row, conditional local-data notice, and legal links.
 */
export default function WelcomeScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const isLight = useElevationScheme() === 'light';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wordmarkWidth = Math.min(width * 0.52, 220);

  const { signInWithGoogle, signingIn, signInErrorKey } = useAuth();
  const accountDeleted = useAccountDeletedNotice((state) => state.visible);
  const setAccountDeleted = useAccountDeletedNotice((state) => state.setVisible);
  const { data: lockedData } = useQuery({
    queryKey: ['lockedDataNotice'],
    queryFn: showLockedDataNotice,
    networkMode: 'always', // local read
    gcTime: 0, // re-read on every Welcome visit
  });

  // The deletion confirmation is shown once, on the Welcome visit that follows it.
  useEffect(() => () => setAccountDeleted(false), [setAccountDeleted]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.identity, { paddingTop: insets.top }]}>
        <Wordmark width={wordmarkWidth} color={colors.wordmark} />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.tagline, { color: colors.textSecondary }]}
        >
          {t('welcome.tagline')}
        </Text>
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.space6 }]}>
        <Toast visible={accountDeleted} message={t('account.delete.succeeded')} />
        {signInErrorKey && !signingIn ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
            {t(signInErrorKey)}
          </Text>
        ) : null}

        <Pressable
          onPress={signInWithGoogle}
          disabled={signingIn}
          accessibilityRole="button"
          accessibilityLabel={t('welcome.google.action')}
          accessibilityState={{ disabled: signingIn, busy: signingIn }}
          style={({ pressed }) => [
            styles.googleButton,
            isLight && elevation.elevation1.light,
            {
              borderWidth: isLight ? 1 : hairlineWidth,
              borderColor: isLight ? colors.borderStrong : colors.borderDefault,
              opacity: signingIn ? 0.45 : pressed ? 0.85 : 1,
              transform: [{ scale: pressed && !signingIn ? 0.98 : 1 }],
            },
          ]}
        >
          {signingIn ? (
            <ActivityIndicator color={GOOGLE_TEXT} />
          ) : (
            <View style={styles.googleContent}>
              <GoogleLogo size={GOOGLE_ICON_SIZE} />
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.googleLabel}>
                {t('welcome.google.action')}
              </Text>
            </View>
          )}
        </Pressable>

        <View style={styles.secondaryRow}>
          {[
            { label: t('welcome.createAccount'), route: '/(auth)/sign-up' as const },
            { label: t('welcome.signIn'), route: '/(auth)/sign-in' as const },
          ].map(({ label, route }) => (
            <View key={route} style={styles.halfButton}>
              {isLight ? (
                <Pressable
                  onPress={() => router.push(route)}
                  disabled={signingIn}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ disabled: signingIn }}
                  style={({ pressed }) => [
                    styles.secondaryOutlineButton,
                    {
                      borderColor: colors.borderStrong,
                      opacity: signingIn ? 0.45 : pressed ? 0.85 : 1,
                      transform: [{ scale: pressed && !signingIn ? 0.98 : 1 }],
                    },
                  ]}
                >
                  <Text style={[styles.secondaryOutlineLabel, { color: colors.textPrimary }]}>
                    {label}
                  </Text>
                </Pressable>
              ) : (
                <Button
                  label={label}
                  variant="secondary"
                  disabled={signingIn}
                  onPress={() => router.push(route)}
                />
              )}
            </View>
          ))}
        </View>

        {lockedData ? (
          <Text style={[styles.mutedLine, { color: colors.textMuted }]}>
            {t('welcome.lockedDataNotice')}
          </Text>
        ) : null}

        <Text
          style={[
            styles.mutedLine,
            { color: isLight ? colors.textSecondary : colors.textMuted },
          ]}
        >
          {t('welcome.legal.prefix')}
          <Text
            accessibilityRole="link"
            style={[
              styles.legalLink,
              { color: isLight ? colors.textPrimary : colors.textSecondary },
            ]}
            onPress={() => router.push('/(auth)/terms')}
          >
            {t('welcome.legal.terms')}
          </Text>
          {t('welcome.legal.and')}
          <Text
            accessibilityRole="link"
            style={[
              styles.legalLink,
              { color: isLight ? colors.textPrimary : colors.textSecondary },
            ]}
            onPress={() => router.push('/(auth)/privacy')}
          >
            {t('welcome.legal.privacy')}
          </Text>
        </Text>
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  container: {
    flex: 1,
    paddingHorizontal: spacing.space6,
  },
  identity: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space4,
  },
  tagline: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    fontWeight: t.typography.body.fontWeight,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
  actions: {
    gap: spacing.space3,
  },
  googleButton: {
    width: '100%',
    height: componentSize.buttonHeight,
    borderRadius: radius.md,
    borderWidth: hairlineWidth,
    backgroundColor: GOOGLE_SURFACE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
  },
  googleContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space2,
  },
  googleLabel: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
    color: GOOGLE_TEXT,
    textAlign: 'center',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: spacing.space3,
  },
  halfButton: {
    flex: 1,
  },
  secondaryOutlineButton: {
    width: '100%',
    height: componentSize.buttonHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
  },
  secondaryOutlineLabel: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
    textAlign: 'center',
  },
  mutedLine: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    textAlign: 'center',
  },
  legalLink: {
    textDecorationLine: 'underline',
  },
  error: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    fontWeight: t.typography.body.fontWeight,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
