import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Text, View } from 'react-native';
import { create } from 'zustand';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { useBackupState, useConflictSheet } from '@/features/backup/useBackup';
import { useTourDone } from '@/features/onboarding/SectionTour';
import { createStyles, spacing, useColors } from '@/theme/tokens';

import { downloadApkUpdate, installedVersion, retryApkUpdate, useApkUpdate } from './apkUpdate';
import { downloadLargeUpdate, retryAppUpdate, useAppUpdate } from './appUpdate';
import { useWhatsNew } from './whatsNew';

/** Offers closed with ✕, Back or a tap outside: gone until they next come back to the app. */
export const useClosedUpdates = create<{ closed: readonly string[] }>(() => ({ closed: [] }));

interface Offer {
  key: 'ota' | 'ota-failed' | 'apk' | 'apk-failed';
  /** The version row: the installed one, and the new one when it is known. */
  from: string | null;
  to: string | null;
  sizeBytes: number | null;
  error: string | null;
  action: string;
  onPress: () => void;
}

/**
 * What there is to offer now, or null. OTA updates carry hot fixes and always go first: while the
 * OTA side has anything going on, the APK offers nothing. A download that runs by itself or after
 * the tap shows nothing; a failed one offers Try again. An update over the air carries no version
 * number of its own before it is downloaded, so its row names the installed version alone.
 */
function useOffer(): Offer | null {
  const { t } = useTranslation('home');
  const ota = useAppUpdate((s) => s.phase);
  const otaSize = useAppUpdate((s) => s.sizeBytes);
  const apk = useApkUpdate((s) => s.phase);
  const failedStep = useApkUpdate((s) => s.failedStep);
  const release = useApkUpdate((s) => s.release);

  return useMemo(() => {
    const base = { from: installedVersion(), to: null, sizeBytes: null, error: null };
    const retry = t('update.retry');
    if (ota === 'large') {
      return {
        ...base,
        key: 'ota',
        sizeBytes: otaSize,
        action: t('update.action'),
        onPress: () => void downloadLargeUpdate(),
      };
    }
    if (ota === 'failed') {
      return {
        ...base,
        key: 'ota-failed',
        error: t('update.failed'),
        action: retry,
        onPress: () => void retryAppUpdate(),
      };
    }
    if (ota !== 'idle' || !release) return null;
    const next = { ...base, to: release.version };
    if (apk === 'available') {
      return {
        ...next,
        key: 'apk',
        sizeBytes: release.size,
        action: t('update.action'),
        onPress: () => void downloadApkUpdate(),
      };
    }
    if (apk === 'failed') {
      const error =
        failedStep === 'install'
          ? t('apk.failedInstall')
          : failedStep === 'open'
            ? t('apk.failedOpen')
            : t('apk.failedDownload');
      return {
        ...next,
        key: 'apk-failed',
        error,
        action: retry,
        onPress: () => void retryApkUpdate(),
      };
    }
    return null;
  }, [ota, otaSize, apk, failedStep, release, t]);
}

/**
 * Something else is, or is about to be, over Home: the backup conflict (it asks for a decision),
 * "What's new", or Home's first-run tour. The update sheet waits for it. The tour never starts
 * while Home's data fails to load, so then it isn't waited for.
 */
export function useHomeBusy(homeFailed: boolean): boolean {
  const { data: backup, isPending: backupPending } = useBackupState();
  const conflictDismissed = useConflictSheet((s) => s.dismissed);
  const { data: whatsNew, isPending: whatsNewPending } = useWhatsNew();
  const { data: tourDone } = useTourDone('home');
  return (
    backupPending ||
    (Boolean(backup?.conflict) && !conflictDismissed) ||
    whatsNewPending ||
    Boolean(whatsNew?.open) ||
    tourDone === undefined ||
    (!tourDone && !homeFailed)
  );
}

/** Megabytes, rounded up so it never reads smaller than it is. */
function megabytes(bytes: number): number {
  return Math.ceil(bytes / (1024 * 1024));
}

/**
 * "Update available" over Home (Zaki, Dec 26, in place of the two cards): the version, the size
 * when it is known, and one Update button. Closing it lasts until they next come back to the app:
 * it shows on every return until they update (Zaki, Dec 26). The checks and the installs run in UpdateRunner, from the app's layout.
 */
export function UpdateSheet({ blocked = false }: { blocked?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('home');
  const offer = useOffer();
  const closed = useClosedUpdates((s) => s.closed);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') useClosedUpdates.setState({ closed: [] });
    });
    return () => sub.remove();
  }, []);
  // The last offer stays drawn while the sheet slides out.
  const [last, setLast] = useState(offer);
  if (offer && offer !== last) setLast(offer);
  const shown = offer ?? last;
  if (!shown) return null;

  const visible = Boolean(offer) && !closed.includes(shown.key) && focused && !blocked;
  const close = () => useClosedUpdates.setState({ closed: [...closed, shown.key] });
  const { from, to, sizeBytes, error } = shown;

  return (
    <BottomSheet
      visible={visible}
      title={t('update.title')}
      closeAccessibilityLabel={t('update.close')}
      onClose={close}
      errorText={error}
      confirm={
        <View style={styles.footer}>
          {sizeBytes !== null && sizeBytes > 0 ? (
            <Text style={[styles.size, { color: colors.textMuted }]}>
              {t('update.size', { size: megabytes(sizeBytes) })}
            </Text>
          ) : null}
          <Button label={shown.action} onPress={shown.onPress} />
        </View>
      }
    >
      {from ? (
        <View accessible style={styles.row}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>{t('update.version')}</Text>
          <Text style={[styles.value, { color: colors.textSecondary }]}>
            {to ? t('update.versionChange', { from, to }) : from}
          </Text>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
  },
  label: { fontFamily: t.fontFamily, ...t.typography.body },
  value: { fontFamily: t.fontFamily, ...t.typography.secondary },
  footer: {
    gap: spacing.space5,
  },
  // Close under the card, the button further down. Start-aligned through the layout (bug-035).
  size: {
    fontFamily: t.fontFamily,
    ...t.typography.secondary,
    alignSelf: 'flex-start',
    marginTop: -spacing.space2,
  },
}));
