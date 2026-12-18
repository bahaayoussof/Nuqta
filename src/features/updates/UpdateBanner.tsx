import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, AppState, Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { Icon } from '@/design-system/Icon';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';

import {
  checkForAppUpdate,
  downloadAppUpdate,
  restartForAppUpdate,
  updatesEnabled,
  useAppUpdate,
} from './appUpdate';

/**
 * Home's update banner (EAS Update, Dec 18). Shown only when a newer update exists: the user taps
 * «تحديث» / Update, the download runs while they keep using the app, then the banner offers a
 * restart. Nothing downloads without the tap (owner, 2026-12-18). Checks when Home first shows,
 * and when the app comes back to the front (at most hourly).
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
    label = t('update.restart');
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
        onPress={() => void (phase === 'ready' ? restartForAppUpdate() : downloadAppUpdate())}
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
    </View>
  );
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
