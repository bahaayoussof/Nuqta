import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';

import { downloadApkUpdate, retryApkUpdate, useApkUpdate } from './apkUpdate';
import { useAppUpdate } from './appUpdate';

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
  const phase = useApkUpdate((s) => s.phase);
  const failedStep = useApkUpdate((s) => s.failedStep);
  const version = useApkUpdate((s) => s.release?.version ?? '');

  // The check, and the install on leaving, run in ApkUpdateRunner (UpdateRunner.tsx), from the
  // app's layout, so a newer APK found while Home is hidden is already here when Home opens.
  if (otaPhase !== 'idle' || (phase !== 'available' && phase !== 'failed')) return null;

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
