import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Icon, type IconName } from '@/components/Icon';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { saveNotificationPrefs } from '@/services/notifications/notificationPrefs';

import {
  applyNotificationsState,
  notificationsKey,
  setNotifications,
  useNotificationsAsk,
} from './useNotifications';

/**
 * "Can we send you notifications?" (1.2.0, Zaki Dec 26, look 2): shown once, after the first new
 * transaction is saved, before Android's own prompt. "Not now", ✕ and Android's back only close
 * it: Android's prompt is never spent on someone who said no here, and the Settings switch can
 * still turn them on.
 */
export function NotificationsAskSheet() {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useColors();
  const qc = useQueryClient();
  const visible = useNotificationsAsk((s) => s.visible);

  const close = () => {
    useNotificationsAsk.setState({ visible: false });
    void saveNotificationPrefs({ asked: true })
      .then(() => applyNotificationsState())
      .then((state) => qc.setQueryData(notificationsKey, state));
  };
  const turnOn = () => {
    useNotificationsAsk.setState({ visible: false });
    void setNotifications(true).then((state) => qc.setQueryData(notificationsKey, state));
  };

  const rows: { icon: IconName; title: string; hint: string }[] = [
    {
      icon: 'cloudDownload',
      title: t('settings:notifications.ask.update'),
      hint: t('settings:notifications.ask.updateHint'),
    },
    {
      icon: 'cloud',
      title: t('settings:notifications.ask.backup'),
      hint: t('settings:notifications.ask.backupHint'),
    },
  ];

  return (
    <BottomSheet
      visible={visible}
      title={t('settings:notifications.ask.title')}
      closeAccessibilityLabel={t('settings:notifications.ask.notNow')}
      onClose={close}
      cancelLabel={t('settings:notifications.ask.notNow')}
      primaryAction={{ label: t('settings:notifications.ask.turnOn'), onPress: turnOn }}
    >
      <View>
        {rows.map((row, i) => (
          <View
            key={row.icon}
            style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }]}
          >
            <View style={[styles.iconCircle, { backgroundColor: colors.surfaceSubtle }]}>
              <Icon name={row.icon} color={colors.textPrimary} />
            </View>
            <View style={styles.text}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{row.title}</Text>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>{row.hint}</Text>
            </View>
          </View>
        ))}
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {t('settings:notifications.ask.note')}
        </Text>
      </View>
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  text: { flex: 1, alignItems: 'flex-start' },
  title: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  hint: { fontFamily: t.fontFamily, ...t.typography.secondary },
  note: {
    alignSelf: 'flex-start',
    fontFamily: t.fontFamily,
    ...t.typography.caption,
    paddingHorizontal: spacing.space4,
    paddingBottom: spacing.space4,
  },
}));
