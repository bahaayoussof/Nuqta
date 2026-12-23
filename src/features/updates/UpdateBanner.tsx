import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { Icon } from '@/design-system/Icon';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { backupsSettled } from '@/services/backup/backupQueue';

import {
  downloadLargeUpdate,
  restartOnLeave,
  retryAppUpdate,
  updateInBackground,
  updatesEnabled,
  useAppUpdate,
} from './appUpdate';

/** Megabytes for the big-update card, rounded up so it never reads smaller than it is. */
function megabytes(bytes: number): string {
  return String(Math.ceil(bytes / (1024 * 1024)));
}

/**
 * Home's update banner (EAS Update). Updates carry hot fixes (owner, 2026-12-19): on Wi-Fi (or,
 * in 1.0.0, up to 10 MB with a known size) one downloads by itself with nothing on screen;
 * otherwise it shows its size and a Download button — without a size when the size can't be
 * read (see appUpdate.ts). The banner otherwise shows only when a download
 * failed, with Try again (no banner while it downloads or once it's ready). Once downloaded, the
 * app restarts on it when the user leaves the app from one of the tabs: leaving from a form or a
 * pushed screen would lose what they typed, so it waits for the
 * next time (Home stays mounted under pushed screens, so this still runs).
 * Checks when Home first shows, and when the app comes back to the front (at most hourly).
 */
export function UpdateBanner() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('home');
  const phase = useAppUpdate((s) => s.phase);
  const sizeBytes = useAppUpdate((s) => s.sizeBytes);
  useEffect(() => {
    if (!updatesEnabled()) return;
    void updateInBackground();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void updateInBackground();
    });
    return () => sub.remove();
  }, []);

  if (phase === 'idle' || phase === 'downloading') return null;
  if (phase === 'ready') return <RestartOnLeave />;

  let message: string;
  let label: string | null = null;
  let onPress: () => void = () => undefined;
  if (phase === 'large') {
    message =
      sizeBytes !== null && sizeBytes > 0
        ? t('update.large', { size: megabytes(sizeBytes) })
        : t('update.available');
    label = t('update.download');
    onPress = () => void downloadLargeUpdate();
  } else {
    message = t('update.failed');
    label = t('update.retry');
    onPress = () => void retryAppUpdate();
  }

  const action =
    label !== null ? (
      <Button label={label} size="compact" fullWidth={false} onPress={onPress} />
    ) : null;

  return (
    <View
      style={[
        styles.banner,
        phase === 'failed'
          ? { backgroundColor: colors.warningSurface, borderColor: colors.warning }
          : { backgroundColor: colors.surface, borderColor: colors.borderDefault },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Icon
        name={phase === 'failed' ? 'alert' : 'refresh'}
        color={phase === 'failed' ? colors.warning : colors.textPrimary}
      />
      <View style={styles.textSlot}>
        <Text style={[styles.text, { color: colors.textPrimary }]}>{message}</Text>
      </View>
      {action}
    </View>
  );
}

/**
 * Restarts on the downloaded update when the user leaves the app from one of the tabs. Mounted
 * only once the download is done, so the banner reads the route only then.
 */
function RestartOnLeave() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      // After the automatic backup that leaving the app starts: a restart now would cut it off.
      if (next === 'background') {
        void backupsSettled().then(() => restartOnLeave(pathnameRef.current));
      }
    });
    return () => sub.remove();
  }, []);
  return null;
}

const useStyles = createStyles((t) => ({
  banner: {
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
