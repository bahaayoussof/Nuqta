import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { Wordmark } from '@/design-system/Wordmark';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { GoogleButton } from '@/features/backup/GoogleButton';
import {
  backupActionErrorKey,
  useBackupActions,
  useStartBackup,
} from '@/features/backup/useBackup';
import { NameSheet } from '@/features/profile/NameSheet';
import { StoreStatusView } from '@/features/store/StoreStatusView';
import { useMarkStarted, useStoreGate } from '@/features/store/useStoreGate';
import { countForm } from '@/lib/countForm';
import { formatDateTime } from '@/lib/dates';
import { requireCurrentStore } from '@/services/local/localStore';

/**
 * First run: one "Continue with Google". After Google's screens it looks for a Drive backup:
 * found → its date and counts, restore or start empty (a later backup then asks how to settle the
 * two copies); none → straight in, with backup linked. "Use without an account" keeps the app
 * offline-first: a sheet asks for the name Home greets (kept in the local store, so a later backup
 * carries it); Continue waits for a name, and closing the sheet stays here. Stopped on "Backup
 * found" (signed in, not started), the next start offers that backup again without Google's screens.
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
  const [askingName, setAskingName] = useState(false);
  // Stopped on "Backup found" last time (signed in, not started): offer that backup again.
  const resumed = useStartBackup(gate.state === 'ready');

  if (gate.state !== 'ready') {
    return <StoreStatusView state={gate.state} onRetry={gate.retry} />;
  }

  const enter = async () => {
    await markStarted();
    router.replace('/(app)/(tabs)' as Href);
  };
  const enterWithName = async (name: string) => {
    const store = requireCurrentStore();
    await store.setProfile({ ...(await store.profile()), displayName: name });
    setAskingName(false);
    await enter();
  };
  const found = linkForRestore.data ?? (linkForRestore.isIdle ? resumed.data : null);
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
                // Each count picks its own form ("1 person", "شخصين", "3 أشخاص"): `n`, not
                // `count`, since i18next plurals need Intl.PluralRules (cerebrum).
                persons: t(`backup:start.foundPersons.${countForm(found.persons)}`, {
                  n: found.persons,
                }),
                occasions: t(`backup:start.foundOccasions.${countForm(found.occasions)}`, {
                  n: found.occasions,
                }),
                transactions: t(`backup:start.foundTransactions.${countForm(found.transactions)}`, {
                  n: found.transactions,
                }),
              })}
            </Text>
            <Button
              label={t('backup:start.confirm')}
              loading={restore.isPending}
              disabled={busy}
              onPress={() => restore.mutate(undefined, { onSuccess: () => void enter() })}
            />
            <Button
              label={t('backup:start.startEmpty')}
              variant="neutral"
              disabled={busy}
              onPress={() => void enter()}
            />
          </>
        ) : (
          <>
            <GoogleButton
              label={t('backup:start.continueWithGoogle')}
              busy={linkForRestore.isPending}
              disabled={busy}
              onPress={() =>
                linkForRestore.mutate(undefined, {
                  onSuccess: (latest) => {
                    if (!latest) void enter();
                  },
                })
              }
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              hitSlop={spacing.space3}
              onPress={() => setAskingName(true)}
              style={styles.skip}
            >
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                {t('backup:start.withoutGoogle')}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      <NameSheet
        visible={askingName}
        title={t('backup:start.nameTitle')}
        subtitle={t('backup:start.nameBody')}
        buttonLabel={t('backup:start.nameContinue')}
        onClose={() => setAskingName(false)}
        onSave={(name) => void enterWithName(name)}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  container: { flex: 1, paddingHorizontal: spacing.space6 },
  identity: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.space4 },
  actions: { gap: spacing.space3 },
  skip: { alignItems: 'center', paddingVertical: spacing.space2 },
  title: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'center' },
  body: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'center' },
}));
