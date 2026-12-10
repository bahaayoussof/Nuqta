import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { useAuth, useEmailLink } from '@/features/auth/useAuth';
import { SessionCheckView } from '@/features/auth/SessionCheckView';

/** Codes already exchanged in this app run: a code is exchanged once, even if the route remounts. */
const exchangedCodes = new Set<string>();

/**
 * Deep-link landing route for `nuqta://callback` (plan.md, research.md §Deep-link scheme and
 * redirect URLs, contracts/auth-service.md `exchangeEmailLinkCode`).
 *
 * - Google sign-in in flight: the Android OAuth return lands here too, but `signInWithGoogle()`
 *   owns that code (T041 (a)), so this only shows the loading state.
 * - Email link with `?code=` (T041 sign-up confirmation, T059 recovery): exchanged once; sign-up
 *   lets the `(auth)` guard move the user into `(app)`, recovery goes to `reset-password`.
 * - Expired, used or wrong-device link (Supabase `?error=`, or a refused code): a localized error
 *   with "request new confirmation email" and "request a new link" actions (FR-028).
 * - Anything else (a finished or failed Google attempt) returns to Welcome, which shows its result.
 */
export default function CallbackScreen() {
  const styles = useStyles();
  const { t } = useTranslation('auth');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signingIn, signInErrorKey } = useAuth();
  const { exchange, exchanging, linkType, emailLinkErrorKey } = useEmailLink();
  const params = useLocalSearchParams<{ code?: string; error?: string }>();
  const code = typeof params.code === 'string' ? params.code : undefined;

  useEffect(() => {
    if (code && !signingIn && !exchangedCodes.has(code)) {
      exchangedCodes.add(code);
      exchange(code);
    }
  }, [code, signingIn, exchange]);

  if (linkType === 'recovery') {
    return <Redirect href="/(auth)/reset-password" />;
  }

  const errorKey =
    emailLinkErrorKey ?? (params.error && !signInErrorKey ? 'callback.errors.linkExpired' : null);

  if (!errorKey) {
    if (signingIn || code) {
      // Exchanging, or signed in and about to be redirected by the `(auth)` guard.
      return <SessionCheckView failed={false} onRetry={() => undefined} />;
    }
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.space6, paddingBottom: insets.bottom + spacing.space6 },
      ]}
    >
      <Text accessibilityRole="alert" style={[styles.body, { color: colors.textPrimary }]}>
        {t(errorKey)}
      </Text>
      {errorKey === 'callback.errors.linkExpired' ? (
        <>
          <Button
            label={t('callback.requestConfirmationEmail')}
            onPress={() => router.replace('/(auth)/sign-up')}
          />
          <Button
            label={t('resetPassword.requestNewLink')}
            variant="secondary"
            onPress={() => router.replace('/(auth)/forgot-password')}
          />
        </>
      ) : (
        <Button
          label={t('session.retry')}
          loading={exchanging}
          onPress={() => code && exchange(code)}
        />
      )}
    </ScrollView>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  content: {
    gap: spacing.space4,
    paddingHorizontal: spacing.space6,
  },
  body: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    fontWeight: t.typography.body.fontWeight,
    lineHeight: t.typography.body.lineHeight,
  },
}));
