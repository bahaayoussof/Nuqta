import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Text, View } from 'react-native';
import { create } from 'zustand';

import { BottomSheet } from '@/components/BottomSheet';
import { useCentredWords } from '@/components/opticalCentring';
import { useBackupState, useConflictSheet } from '@/features/backup/useBackup';
import { useNotificationsAsk } from '@/features/notifications/useNotifications';
import { useTourDone } from '@/features/onboarding/SectionTour';
import { systemScreenOpen } from '@/lib/systemScreen';
import { backupsSettled } from '@/services/backup/backupQueue';
import {
  componentSize,
  createStyles,
  radius,
  spacing,
  useColors,
  useLanguageTokens,
} from '@/theme/tokens';

import { NuqtaAppUpdater } from '../../../modules/app-updater';

import { applyApkUpdate, downloadApkUpdate, retryApkUpdate, useApkUpdate } from './apkUpdate';
import {
  downloadLargeUpdate,
  restartForAppUpdate,
  retryAppUpdate,
  useAppUpdate,
} from './appUpdate';
import { useWhatsNew } from './whatsNew';

/** Offers closed with ✕, Back or a tap outside: gone until they next come back to the app. */
export const useClosedUpdates = create<{ closed: readonly string[] }>(() => ({ closed: [] }));

interface Offer {
  key: 'ota' | 'ota-failed' | 'apk' | 'apk-failed';
  /** The new version, when it is known. */
  version: string | null;
  sizeBytes: number | null;
  error: string | null;
  action: string;
  onPress: () => void;
  /** On its way in: no button, the row fills. A percent is null when it can't be known. */
  busy?: { percent: number | null };
  /** The download its button starts: the open sheet watches it from the tap. */
  starts?: Watched;
}

/** The download the open sheet is showing, so it can be applied the moment it is in. */
type Watched = 'ota' | 'apk' | null;

/** Whether Android will install with no screen of its own. */
function installsSilently(): boolean {
  try {
    return NuqtaAppUpdater?.canInstallSilently() ?? false;
  } catch {
    return false;
  }
}

/**
 * What there is to offer now, or null. OTA updates carry hot fixes and always go first: while the
 * OTA side has anything going on, the APK offers nothing. A download that runs by itself shows
 * nothing; one the user asked for shows how far it is; a failed one offers Try again. An update
 * over the air carries no version
 * number of its own before it is downloaded, so its row has the size alone.
 */
function useOffer(watched: Watched): Offer | null {
  const { t } = useTranslation('home');
  const ota = useAppUpdate((s) => s.phase);
  const otaSize = useAppUpdate((s) => s.sizeBytes);
  const apk = useApkUpdate((s) => s.phase);
  const failedStep = useApkUpdate((s) => s.failedStep);
  const otaTapped = useAppUpdate((s) => s.tapped);
  const apkTapped = useApkUpdate((s) => s.tapped);
  const percent = useApkUpdate((s) => s.percent);
  const awaitingPermission = useApkUpdate((s) => s.awaitingPermission);
  const confirmPending = useApkUpdate((s) => s.confirmPending);
  const release = useApkUpdate((s) => s.release);

  return useMemo(() => {
    const base = { version: null, sizeBytes: null, error: null };
    const retry = t('update.retry');
    if (ota === 'large') {
      return {
        ...base,
        key: 'ota',
        starts: 'ota',
        sizeBytes: otaSize,
        action: t('update.action'),
        onPress: () => void downloadLargeUpdate(),
      };
    }
    if (ota === 'failed') {
      return {
        ...base,
        key: 'ota-failed',
        starts: 'ota',
        error: t('update.failed'),
        action: retry,
        onPress: () => void retryAppUpdate(),
      };
    }
    const busy = { ...base, action: '', onPress: () => {} };
    if ((ota === 'downloading' && otaTapped) || (ota === 'ready' && watched === 'ota')) {
      // expo-updates counts files, not bytes: a percent from it would jump to the end and wait.
      const percent = ota === 'ready' ? 100 : null;
      return { ...busy, key: 'ota', sizeBytes: otaSize, busy: { percent } };
    }
    if (ota !== 'idle' || !release) return null;
    const next = { ...base, version: release.version, sizeBytes: release.size };
    const coming = {
      ...busy,
      key: 'apk' as const,
      version: next.version,
      sizeBytes: next.sizeBytes,
    };
    if (apk === 'downloading') return { ...coming, busy: { percent } };
    if (watched === 'apk' && (apk === 'downloaded' || apk === 'installing')) {
      return { ...coming, busy: { percent: 100 } };
    }
    // Downloaded while the sheet was closed, and Android has a screen to show: on their tap.
    if (
      apk === 'downloaded' &&
      apkTapped &&
      !awaitingPermission &&
      !confirmPending &&
      !installsSilently()
    ) {
      return {
        ...next,
        key: 'apk',
        action: t('update.action'),
        onPress: () => void applyApkUpdate(),
      };
    }
    if (apk === 'available') {
      return {
        ...next,
        key: 'apk',
        starts: 'apk',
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
        starts: failedStep === 'download' ? 'apk' : null,
        error,
        action: retry,
        onPress: () => void retryApkUpdate(),
      };
    }
    return null;
  }, [
    ota,
    otaSize,
    otaTapped,
    apk,
    apkTapped,
    percent,
    awaitingPermission,
    confirmPending,
    failedStep,
    release,
    watched,
    t,
  ]);
}

/**
 * Something else is, or is about to be, over Home: the backup conflict (it asks for a decision),
 * "What's new", the notifications question, or Home's first-run tour. The update sheet waits for it. The tour never starts
 * while Home's data fails to load, so then it isn't waited for.
 */
export function useHomeBusy(homeFailed: boolean): boolean {
  const { data: backup, isPending: backupPending } = useBackupState();
  const conflictDismissed = useConflictSheet((s) => s.dismissed);
  const { data: whatsNew, isPending: whatsNewPending } = useWhatsNew();
  const { data: tourDone } = useTourDone('home');
  const asking = useNotificationsAsk((s) => s.visible);
  return (
    asking ||
    backupPending ||
    (Boolean(backup?.conflict) && !conflictDismissed) ||
    whatsNewPending ||
    Boolean(whatsNew?.open) ||
    tourDone === undefined ||
    (!tourDone && !homeFailed)
  );
}

/**
 * Applies the download the open sheet is showing as soon as it is in, once the automatic backup
 * has settled. Closing the sheet or leaving the app meanwhile calls it off.
 */
function useApplyWhenIn(watched: Watched, done: () => void): void {
  const ota = useAppUpdate((s) => s.phase);
  const apk = useApkUpdate((s) => s.phase);
  const ready = watched === 'ota' ? ota === 'ready' : watched === 'apk' && apk === 'downloaded';
  const now = useRef({ watched, done });
  useEffect(() => {
    now.current = { watched, done };
  });
  useEffect(() => {
    if (!ready) return;
    const key = watched;
    const stillThere = () => now.current.watched === key && AppState.currentState !== 'background';
    void backupsSettled().then(async () => {
      if (!stillThere()) return;
      await (key === 'ota' ? restartForAppUpdate() : applyApkUpdate(stillThere));
      now.current.done();
    });
  }, [ready, watched]);
}

/** Megabytes, rounded up so it never reads smaller than it is. */
function megabytes(bytes: number): number {
  return Math.ceil(bytes / (1024 * 1024));
}

/**
 * "Update available" over Home (Zaki, Dec 26, in place of the two cards): one row with the new
 * version and the size, as far as they are known ("v1.1.0 • 24 MB"), and one Update button. After
 * the tap the row fills as the download comes in (design 5), and an open sheet applies it the
 * moment it is in: a restart for an update over the air, the install for an APK. Closed, or with the
 * app left, it goes on by itself and is applied on the next leave from a tab, so nothing they type
 * is lost. Closing it lasts until they next come back to the app: it shows on every return until
 * they update (Zaki, Dec 26). The checks and the installs on leaving run in UpdateRunner.
 */
export function UpdateSheet({ blocked = false }: { blocked?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  // The download's words stand where the button's were, and sit where they sat.
  const busyWords = useCentredWords(useLanguageTokens().typography.bodyStrong.fontSize);
  const { t } = useTranslation('home');
  const [watched, setWatched] = useState<Watched>(null);
  const offer = useOffer(watched);
  const closed = useClosedUpdates((s) => s.closed);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    // Back from a screen of ours (a picker, sign-in) isn't coming back to the app.
    let away = true;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') away = !systemScreenOpen();
      if (next === 'active' && away) useClosedUpdates.setState({ closed: [] });
      // Left during a download: it is applied on a later leave, not the moment they are back.
      if (next === 'background') setWatched(null);
    });
    return () => sub.remove();
  }, []);
  // The last offer stays drawn while the sheet slides out.
  const [last, setLast] = useState(offer);
  if (offer && offer !== last) setLast(offer);
  const shown = offer ?? last;
  const visible = Boolean(offer && !closed.includes(offer.key)) && focused && !blocked;

  const coming: Watched = offer?.busy ? (offer.key as Watched) : null;
  if (visible && coming && coming !== watched && AppState.currentState !== 'background') {
    setWatched(coming);
  } else if (!visible && watched) {
    setWatched(null);
  }
  useApplyWhenIn(watched, () => setWatched(null));

  if (!shown) return null;
  const close = () => useClosedUpdates.setState({ closed: [...closed, shown.key] });
  const { version, sizeBytes, error, busy } = shown;
  const details = [
    version ? `v${version}` : null,
    sizeBytes !== null && sizeBytes > 0 ? t('update.size', { size: megabytes(sizeBytes) }) : null,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <BottomSheet
      visible={visible}
      title={t('update.title')}
      smallTitle
      closeAccessibilityLabel={t('update.close')}
      onClose={close}
      errorText={error}
      primaryAction={
        busy
          ? undefined
          : {
              label: shown.action,
              onPress: () => {
                if (shown.starts) setWatched(shown.starts);
                shown.onPress();
              },
            }
      }
      confirm={
        busy ? (
          <View
            accessible
            accessibilityRole="progressbar"
            style={[styles.busy, { backgroundColor: colors.sheetHandle }]}
          >
            <Text
              style={[
                styles.busyText,
                busyWords(t('update.downloading')),
                { color: colors.textPrimary },
              ]}
            >
              {busy.percent === null
                ? t('update.downloading')
                : t('update.downloadingPercent', { percent: busy.percent })}
            </Text>
          </View>
        ) : undefined
      }
    >
      {details ? (
        <View accessible style={styles.row}>
          {busy?.percent ? (
            <View
              testID="update-fill"
              style={[
                styles.fill,
                { width: `${busy.percent}%`, backgroundColor: colors.borderStrong },
              ]}
            />
          ) : null}
          <Text style={[styles.label, { color: colors.textPrimary }]}>{t('update.version')}</Text>
          {/* Isolated as left-to-right, so that Arabic doesn't reorder "v1.1.0 • 24 MB". */}
          <Text style={[styles.value, { color: colors.textSecondary }]}>
            {`\u2066${details}\u2069`}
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
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space4 + 2,
  },
  // The download, filling the row from its start (right in Arabic).
  fill: { position: 'absolute', top: 0, bottom: 0, start: 0 },
  busy: {
    minHeight: componentSize.buttonHeight,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
  },
  busyText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
    textAlign: 'center',
  },
  // Both under the title's size, so the title leads (Zaki's approved look, Dec 26).
  label: { fontFamily: t.fontFamily, ...t.typography.secondary },
  value: { fontFamily: t.fontFamily, ...t.typography.secondary, fontSize: 12 },
}));
