import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';

import { apkUpdatesEnabled, checkApkUpdate, downloadApkUpdate, useApkUpdate } from './apkUpdate';
import { updatesEnabled, useAppUpdate } from './appUpdate';

/** How long the APK check waits for the launch's OTA check before it goes ahead. */
export const OTA_WAIT_MS = 15_000;

/**
 * Home's card for a new APK on GitHub Releases (see apkUpdate.ts). No icon and one Download
 * button (owner, 2026-12-19); the tap opens the APK's link in the browser and the card goes away.
 * If the link can't open, a Try again banner shows. OTA updates carry hot fixes and always go
 * first: while the OTA banner has anything to show, this card shows nothing and the APK check
 * waits.
 */
export function ApkUpdateCard() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('home');
  const otaPhase = useAppUpdate((s) => s.phase);
  const otaCheckedAt = useAppUpdate((s) => s.lastCheckAt);
  const phase = useApkUpdate((s) => s.phase);
  const version = useApkUpdate((s) => s.release?.version ?? '');

  // An OTA check that never ends must not hold the APK check back for the whole launch
  // (hotfix for 1.0.0, 2026-12-21): after OTA_WAIT_MS it goes ahead while the OTA side is idle.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), OTA_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  // After each OTA check that found nothing (at launch, then when the app comes back to the
  // front); checkApkUpdate keeps it to the first check of a launch and then daily.
  useEffect(() => {
    if (!apkUpdatesEnabled() || otaPhase !== 'idle') return;
    if (updatesEnabled() && otaCheckedAt === null && !waited) return;
    void checkApkUpdate();
  }, [otaPhase, otaCheckedAt, waited]);

  if (otaPhase !== 'idle' || (phase !== 'available' && phase !== 'failed')) return null;

  const failed = phase === 'failed';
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
        <Text style={[styles.text, { color: colors.textPrimary }]}>
          {failed ? t('apk.failedOpen') : t('apk.available', { version })}
        </Text>
      </View>
      <Button
        label={failed ? t('update.retry') : t('apk.download')}
        size="compact"
        fullWidth={false}
        onPress={() => void downloadApkUpdate()}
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
