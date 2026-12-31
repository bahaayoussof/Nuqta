import { Redirect, Stack, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { LayoutError } from '@/components/ErrorScreen';
import { ConflictSheet } from '@/features/backup/ConflictSheet';
import { NotificationsRunner } from '@/features/notifications/NotificationsRunner';
import { useAutoBackup } from '@/features/backup/useBackup';
import { StoreStatusView } from '@/features/startup/StoreStatusView';
import { useStoreGate } from '@/features/startup/useStoreGate';
import { UpdateRunner } from '@/features/updates/UpdateRunner';
import { WhatsNewSheet } from '@/features/updates/WhatsNewSheet';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useColors } from '@/theme/tokens';

export { LayoutError as ErrorBoundary };

/**
 * The app's screens. The device's store must be open before any of them renders; a first run
 * goes to the start screen (start fresh, or restore from Google Drive).
 */
export default function AppLayout() {
  const gate = useStoreGate();
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const { i18n } = useTranslation();
  useAutoBackup(gate.state === 'ready' && gate.started);

  if (gate.state !== 'ready') {
    return <StoreStatusView state={gate.state} onRetry={gate.retry} />;
  }
  if (!gate.started) {
    return <Redirect href={'/start' as Href} />;
  }

  // A stack so a pushed screen's AppHeader back action returns to the previous screen.
  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          // A pushed screen slides over from the reading direction's end, and back the same way
          // (Zaki, Dec 29: smooth). The app's direction is a style, which the phone's own
          // animations do not follow.
          animation: reduceMotion
            ? 'none'
            : i18n.dir() === 'rtl'
              ? 'ios_from_left'
              : 'ios_from_right',
          // Without it the navigator's light background flashes in the dark theme.
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen
          name="transaction/new"
          options={{
            presentation: 'transparentModal',
            // Up from the bottom and back down, solid: fading it drew it and the screen under it
            // over each other (Zaki, Dec 31).
            animation: reduceMotion ? 'none' : 'slide_from_bottom',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
      </Stack>
      <ConflictSheet />
      <WhatsNewSheet />
      {/* The update checks run here, not in Home, whose tab is frozen while hidden (Zaki, Dec 26). */}
      <UpdateRunner />
      {/* Notifications (1.2.0): reminders, taps, and the sheet that asks once. */}
      <NotificationsRunner />
    </>
  );
}
