import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, AppState, Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { Icon } from '@/design-system/Icon';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';

import {
  checkForAppUpdate,
  downloadAppUpdate,
  isSafeToRestart,
  restartForAppUpdate,
  updatesEnabled,
  useAppUpdate,
} from './appUpdate';

/**
 * Home's update banner (EAS Update, Dec 18). Shown only when a newer update exists: the user taps
 * «تحديث» / Update, the download runs while they keep using the app, and when it is done the app
 * restarts on the new version by itself (owner, 2026-12-18). Nothing downloads without the tap.
 * A restart while a form or a pushed screen is open would lose what they typed, so it waits until
 * they are back on one of the tabs (Home stays mounted under pushed screens, so this still runs).
 * Checks when Home first shows, and when the app comes back to the front (at most hourly).
 */
export function UpdateBanner() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('home');
  const phase = useAppUpdate((s) => s.phase);

  useEffect(() => {
    if (!updatesEnabled()) return;
    void checkForAppUpdate();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void checkForAppUpdate();
    });
    return () => sub.remove();
  }, []);

  if (phase === 'idle') return null;

  let message: string;
  let label: string | null = null;
  if (phase === 'available') {
    message = t('update.available');
    label = t('update.update');
  } else if (phase === 'downloading') {
    message = t('update.downloading');
  } else if (phase === 'ready') {
    message = t('update.ready');
  } else {
    message = t('update.failed');
    label = t('update.retry');
  }

  let action = null;
  if (label === null) {
    action = <ActivityIndicator color={colors.primary} accessibilityLabel={message} />;
  } else {
    action = (
      <Button
        label={label}
        size="compact"
        fullWidth={false}
        onPress={() => void downloadAppUpdate()}
      />
    );
  }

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
      {phase === 'ready' ? <RestartWhenSafe /> : null}
    </View>
  );
}

/**
 * Restarts on the downloaded update as soon as the user is on one of the tabs. Mounted only once
 * the download is done, so the banner reads the route only then.
 */
function RestartWhenSafe() {
  const safe = isSafeToRestart(usePathname());
  useEffect(() => {
    if (safe) void restartForAppUpdate();
  }, [safe]);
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
