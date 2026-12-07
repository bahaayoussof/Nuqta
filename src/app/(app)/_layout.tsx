import { Redirect, Stack } from 'expo-router';

import { useAuth } from '@/features/auth/useAuth';
import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { SessionCheckView } from '@/features/auth/SessionCheckView';
import { AccountDeletedDialog } from '@/features/sync/AccountDeletedDialog';
import { BlockedStoreView } from '@/features/sync/BlockedStoreView';
import { useAccountStore } from '@/features/sync/useAccountStore';
import { useDeletionCheck } from '@/features/sync/useDeletionCheck';
import { useSyncEngine } from '@/features/sync/useSyncEngine';

/**
 * Signed-in route group. No/invalid session → redirect into `(auth)` at `welcome`. With a session,
 * the account's local store must be ready (004 US6) before any screen renders.
 */
export default function AppLayout() {
  // `userId`, not `session`: offline or with sync paused the current local account still opens (FR-004).
  const { userId, profile, loading, error, refresh } = useAuth();
  const destination = resolveRouteGuardDestination(loading, Boolean(userId), Boolean(error));
  const account = useAccountStore(destination === 'app' ? userId : null, profile);
  useSyncEngine(account.state === 'ready' ? account.store : null);
  useDeletionCheck(account.state === 'ready');

  if (destination === 'loading' || destination === 'error') {
    return <SessionCheckView failed={destination === 'error'} onRetry={() => void refresh()} />;
  }

  if (destination === 'auth') {
    return <Redirect href="/(auth)/welcome" />;
  }

  // 007: a newer or unreadable store stays unopened; never the 004 recovery actions (FR-025g/k).
  // (`userId` is set here: the store query only runs for the guard's account.)
  if (account.state === 'update_required' || account.state === 'unreadable') {
    return <BlockedStoreView state={account.state} userId={userId ?? ''} onRetry={account.retry} />;
  }

  if (account.state !== 'ready') {
    return (
      <SessionCheckView
        failed={false}
        init={account.state}
        onRetry={account.retry}
        onRebuild={account.canRebuild ? () => void account.rebuild() : undefined}
      />
    );
  }

  // A stack so Account/Profile's AppHeader back action returns to the previous screen.
  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <AccountDeletedDialog />
    </>
  );
}
