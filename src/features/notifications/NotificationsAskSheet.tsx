import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { useCentredWords } from '@/components/opticalCentring';
import { createStyles, spacing, useColors, useLanguageTokens } from '@/theme/tokens';
import { saveNotificationPrefs } from '@/services/notifications/notificationPrefs';

import {
  applyNotificationsState,
  notificationsKey,
  setNotifications,
  useNotificationsAsk,
} from './useNotifications';

/**
 * "Turn on notifications?" (1.2.0): shown once, after the first new transaction is saved, before
 * Android's own prompt. One card with the two kinds by name, no icons, Turn on and Not now side by
 * side, centred title with no ✕ (Zaki, Dec 28, picture 63). "Not now", Android's back and a scrim
 * tap only close it: Android's prompt is never spent on someone who said no here, and the Settings
 * switch can still turn them on.
 */
export function NotificationsAskSheet() {
  const { t } = useTranslation();
  const styles = useStyles();
  const centred = useCentredWords(useLanguageTokens().typography.body.fontSize);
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

  const rows = [t('settings:notifications.ask.update'), t('settings:notifications.ask.backup')];

  return (
    <BottomSheet
      visible={visible}
      title={t('settings:notifications.ask.title')}
      centredTitle
      closeAccessibilityLabel={t('settings:notifications.ask.notNow')}
      onClose={close}
      cancelLabel={t('settings:notifications.ask.notNow')}
      primaryAction={{ label: t('settings:notifications.ask.turnOn'), onPress: turnOn }}
    >
      <View style={styles.list}>
        {rows.map((row, i) => (
          <View
            key={row}
            style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }]}
          >
            <View
              testID="notifications-ask-dot"
              style={[styles.dot, { backgroundColor: colors.textPrimary }]}
            />
            <Text style={[styles.text, centred(row), { color: colors.textPrimary }]}>{row}</Text>
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  // Rows close together (Zaki, Dec 28, picture 66): 8 above and below each, 8 more inside the card.
  list: { paddingVertical: spacing.space2 },
  // A dot before each name (Zaki, Dec 28, picture 68): at the row start, so on the right in Arabic.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space2,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontFamily: t.fontFamily, ...t.typography.body },
}));
