import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { createStyles, radius, spacing, useColors } from '@/theme/tokens';
import { backupsSettled } from '@/services/backup/backupQueue';

import {
  apkUpdatesEnabled,
  checkApkUpdate,
  downloadApkUpdate,
  installApkOnLeave,
  resumeApkUpdate,
  retryApkUpdate,
  useApkUpdate,
} from './apkUpdate';
import { awayFromTab, isSafeToRestart, updatesEnabled, useAppUpdate } from './appUpdate';

/**
 * Home's card for a new APK on GitHub Releases (see apkUpdate.ts). No icon and one Download
 * button (owner, 2026-12-19); after the tap it goes away and the APK downloads in the background.
 * A failure shows a Try again banner. OTA updates carry hot fixes and always go first: while the
 * OTA banner has anything to show, this card shows nothing and the APK check waits.
 */
export function ApkUpdateCard() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('home');
  const otaPhase = useAppUpdate((s) => s.phase);
  const otaCheckedAt = useAppUpdate((s) => s.lastCheckAt);
  const phase = useApkUpdate((s) => s.phase);
  const failedStep = useApkUpdate((s) => s.failedStep);
  const version = useApkUpdate((s) => s.release?.version ?? '');

  // After each OTA check that found nothing (at launch, then when the app comes back to the
  // front); checkApkUpdate keeps it to the first check of a launch and then daily.
  useEffect(() => {
    if (!apkUpdatesEnabled() || otaPhase !== 'idle') return;
    if (updatesEnabled() && otaCheckedAt === null) return;
    void checkApkUpdate();
  }, [otaPhase, otaCheckedAt]);

  useEffect(() => {
    if (!apkUpdatesEnabled()) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void resumeApkUpdate();
    });
    return () => sub.remove();
  }, []);

  const leave = phase === 'downloaded' ? <InstallOnLeave /> : null;
  if (otaPhase !== 'idle' || (phase !== 'available' && phase !== 'failed')) return leave;

  const failed = phase === 'failed';
  let message = t('apk.available', { version });
  if (failed) {
    message =
      failedStep === 'install'
        ? t('apk.failedInstall')
        : failedStep === 'open'
          ? t('apk.failedOpen')
          : t('apk.failedDownload');
  }

  return (
    <View
      style={[
        styles.card,
        failed
          ? { backgroundColor: colors.warningSurface, borderColor: colors.warning }
          : { backgroundColor: colors.surface, borderColor: colors.borderDefault },
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.textSlot}>
        <Text style={[styles.text, { color: colors.textPrimary }]}>{message}</Text>
      </View>
      <Button
        label={failed ? t('update.retry') : t('apk.download')}
        size="compact"
        fullWidth={false}
        onPress={() => void (failed ? retryApkUpdate() : downloadApkUpdate())}
      />
    </View>
  );
}

/**
 * A downloaded APK that needs no screen installs when the user leaves the app from a tab, like an
 * OTA update: never from a form, where Android stopping the app would lose what they typed.
 * Mounted only once the APK is downloaded, so the card reads the route only then.
 */
function InstallOnLeave() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      // After the automatic backup that leaving the app starts: Android stops the app to install.
      if (next === 'background' && isSafeToRestart(pathnameRef.current)) {
        // The backup can take a while: only while the user is still away from a tab.
        void backupsSettled().then(() => installApkOnLeave(() => awayFromTab(pathnameRef.current)));
      }
    });
    return () => sub.remove();
  }, []);
  return null;
}

const useStyles = createStyles((t) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  textSlot: { flex: 1, alignItems: 'flex-start' },
  text: { fontFamily: t.fontFamily, ...t.typography.body },
}));
