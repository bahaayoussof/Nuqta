import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { Wordmark } from '@/design-system/Wordmark';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { GoogleButton } from '@/features/backup/GoogleButton';
import { backupActionErrorKey, useBackupActions } from '@/features/backup/useBackup';
import { StoreStatusView } from '@/features/store/StoreStatusView';
import { useMarkStarted, useStoreGate } from '@/features/store/useStoreGate';
import { formatDateTime } from '@/lib/dates';

/**
 * First run: start with an empty notebook, or link Google and restore the newest Drive backup
 * (shown with its date and counts before anything is replaced). No account is needed to start.
 */
export default function StartScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const gate = useStoreGate();
  const markStarted = useMarkStarted();
  const { linkForRestore, restore } = useBackupActions();

  if (gate.state !== 'ready') {
    return <StoreStatusView state={gate.state} onRetry={gate.retry} />;
  }

  const enter = async () => {
    await markStarted();
    router.replace('/(app)/(tabs)' as Href);
  };
  const found = linkForRestore.data;
  const busy = linkForRestore.isPending || restore.isPending;
  const errorKey = busy ? null : backupActionErrorKey(restore.error ?? linkForRestore.error);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.identity, { paddingTop: insets.top }]}>
        <Wordmark width={Math.min(width * 0.52, 220)} color={colors.wordmark} />
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {t('backup:start.tagline')}
        </Text>
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.space6 }]}>
        {errorKey ? (
          <Text accessibilityRole="alert" style={[styles.body, { color: colors.error }]}>
            {t(errorKey)}
          </Text>
        ) : null}

        {found ? (
          <>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
              {t('backup:start.foundTitle')}
            </Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              {t('backup:start.foundBody', {
                date: formatDateTime(found.createdAt, i18n.language),
                persons: found.persons,
                occasions: found.occasions,
                transactions: found.transactions,
              })}
            </Text>
            <Button
              label={t('backup:start.confirm')}
              loading={restore.isPending}
              disabled={busy}
              onPress={() => restore.mutate(undefined, { onSuccess: () => void enter() })}
            />
            <Button
              label={t('backup:start.cancel')}
              variant="neutral"
              disabled={busy}
              onPress={() => linkForRestore.reset()}
            />
          </>
        ) : (
          <>
            {linkForRestore.isSuccess ? (
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                {t('backup:start.none')}
              </Text>
            ) : null}
            <Button label={t('backup:start.start')} disabled={busy} onPress={() => void enter()} />
            <GoogleButton
              label={t('backup:start.restore')}
              busy={linkForRestore.isPending}
              disabled={busy}
              onPress={() => linkForRestore.mutate()}
            />
          </>
        )}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  container: { flex: 1, paddingHorizontal: spacing.space6 },
  identity: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.space4 },
  actions: { gap: spacing.space3 },
  title: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'center' },
  body: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'center' },
}));
