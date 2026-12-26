import { Redirect, Stack, type Href } from 'expo-router';

import { LayoutError } from '@/components/ErrorScreen';
import { ConflictSheet } from '@/features/backup/ConflictSheet';
import { NotificationsRunner } from '@/features/notifications/NotificationsRunner';
import { useAutoBackup } from '@/features/backup/useBackup';
import { StoreStatusView } from '@/features/startup/StoreStatusView';
import { useStoreGate } from '@/features/startup/useStoreGate';
import { UpdateRunner } from '@/features/updates/UpdateRunner';
import { WhatsNewSheet } from '@/features/updates/WhatsNewSheet';

export { LayoutError as ErrorBoundary };

/**
 * The app's screens. The device's store must be open before any of them renders; a first run
 * goes to the start screen (start fresh, or restore from Google Drive).
 */
export default function AppLayout() {
  const gate = useStoreGate();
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
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen
          name="transaction/new"
          options={{ presentation: 'transparentModal', animation: 'fade' }}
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
