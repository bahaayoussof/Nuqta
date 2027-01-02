import Constants from 'expo-constants';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { foundBackupWords } from '@/features/backup/foundBackup';
import { backupActionErrorKey, useBackupActions } from '@/features/backup/useBackup';
import { LATEST_RELEASE_URL } from '@/lib/links';
import { phoneSystem } from '@/lib/phoneSystem';
import { exportStoreFiles } from '@/services/db/dbFiles';
import { STORE_FILE } from '@/services/db/localStore';
import { reportError } from '@/services/diagnostics/sentry';
import { sendSupportMessage, SUPPORT_EMAIL } from '@/services/support/supportSender';
import { spacing, useColors, useLanguageTokens } from '@/theme/tokens';

import type { StoreGateState } from './useStoreGate';

/** What each state can offer. A phone out of space only needs space, then Try again. */
const OFFERS: Record<
  Exclude<StoreGateState, 'ready' | 'opening'>,
  { retry?: true; restore?: true; copy?: true; download?: true }
> = {
  failed: { retry: true, restore: true, copy: true },
  unreadable: { retry: true, restore: true, copy: true },
  upgrade_failed: { retry: true, restore: true, copy: true },
  legacy_import_failed: { retry: true },
  storage_full: { retry: true },
  update_required: { download: true, copy: true },
};

/**
 * The ways out when the notebook does not open (audit Dec 24, #13): bring back a Drive backup (the
 * file that does not open is kept on the phone, see `keepBrokenStore`), save a copy of the file, and
 * write to us. Nothing here changes the notebook until the user confirms a backup.
 */
export function RecoveryActions({
  state,
  onRetry,
}: {
  state: Exclude<StoreGateState, 'ready' | 'opening'>;
  onRetry: () => void;
}) {
  const { t, i18n } = useTranslation();
  const colors = useColors();
  const { fontFamily, typography } = useLanguageTokens();
  const { linkForRestore, restore } = useBackupActions();
  const [note, setNote] = useState<string | null>(null);

  const offers = OFFERS[state];
  const found = linkForRestore.data ?? null;
  const busy = linkForRestore.isPending || restore.isPending;
  const errorKey = busy
    ? null
    : (backupActionErrorKey(restore.error ?? linkForRestore.error) ??
      (linkForRestore.isSuccess && !found ? 'backup:errors.notFound' : null));
  const message = errorKey ? t(errorKey) : note;

  const saveCopy = async () => {
    try {
      if (await exportStoreFiles(STORE_FILE)) setNote(t('backup:store.copySaved'));
    } catch (e) {
      reportError('store-copy', e);
      setNote(t('backup:store.copyFailed'));
    }
  };
  const contact = async () => {
    const result = await sendSupportMessage({
      subject: t('backup:store.mailSubject'),
      body: t('backup:store.mail', {
        state,
        version: Constants.expoConfig?.version ?? '',
        // Android's own version, such as 15, not its internal number 35 (spec 022 DC-007).
        os: phoneSystem().version,
      }),
      imageUris: [],
    });
    if (result === 'unavailable') {
      setNote(t('backup:store.mailUnavailable', { email: SUPPORT_EMAIL }));
    }
  };

  const text = [
    typography.body,
    { fontFamily, color: colors.textSecondary, textAlign: 'center' as const },
  ];
  return (
    <View style={{ alignSelf: 'stretch', gap: spacing.space3 }}>
      {message ? (
        <Text accessibilityLiveRegion="polite" style={text}>
          {message}
        </Text>
      ) : null}
      {found ? (
        <>
          <Text style={text}>
            {t('backup:store.restoreBody', foundBackupWords(t, i18n.language, found))}
          </Text>
          <Button
            label={t('backup:start.confirm')}
            loading={restore.isPending}
            disabled={busy}
            onPress={() => restore.mutate()}
          />
        </>
      ) : null}
      {offers.download ? (
        <Button
          label={t('backup:store.download')}
          onPress={() => void Linking.openURL(LATEST_RELEASE_URL).catch(() => undefined)}
        />
      ) : null}
      {offers.retry ? (
        <Button
          label={t('backup:store.retry')}
          variant={found ? 'neutral' : 'primary'}
          disabled={busy}
          onPress={onRetry}
        />
      ) : null}
      {offers.restore && !found ? (
        <Button
          label={t('backup:store.restore')}
          variant="neutral"
          loading={linkForRestore.isPending}
          disabled={busy}
          onPress={() => linkForRestore.mutate()}
        />
      ) : null}
      {offers.copy ? (
        <Button
          label={t('backup:store.saveCopy')}
          variant="neutral"
          disabled={busy}
          onPress={() => void saveCopy()}
        />
      ) : null}
      <Button
        label={t('backup:store.contact')}
        variant="neutral"
        disabled={busy}
        onPress={() => void contact()}
      />
    </View>
  );
}
