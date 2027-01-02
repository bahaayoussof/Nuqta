import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import {
  autoBackupIfDue,
  backupNow,
  deleteAccount,
  enableDrive,
  findRestorableBackup,
  findStartBackup,
  getBackupState,
  hasUnsavedChanges,
  keepThisDevice,
  linkDrive,
  linkForRestore,
  linkedAccount,
  mergeWithLatest,
  restoreLatest,
  retryOnReturn,
  unlinkDrive,
} from '@/services/backup/backupService';
import { currentStoreOrNull } from '@/services/db/localStore';
import { profileKey, useProfile } from '@/features/profile/useProfile';
import { storeGateKey } from '@/features/startup/useStoreGate';
import { type BackupErrorCode, backupErrorKey, toBackupError } from '@/services/backup/errors';
import { reportError } from '@/services/diagnostics/sentry';

export const backupStateKey = ['backup', 'state'] as const;

// No retries: a failure shows at once, without React Query's three tries and their waits.
const LOCAL = { networkMode: 'always', retry: false } as const;

export function useBackupState() {
  return useQuery({ queryKey: backupStateKey, queryFn: getBackupState, ...LOCAL });
}

/**
 * The linked Google account (email, name, photo) for the backup screen and Home; null when not
 * linked. Kept until a link, unlink or restore refreshes the backup queries.
 */
export function useLinkedAccount() {
  return useQuery({
    queryKey: ['backup', 'account'],
    queryFn: () => linkedAccount(),
    staleTime: Infinity,
    ...LOCAL,
  });
}

/**
 * Who the account is, for the Account screen and the top of Settings. The name is the one Home
 * greets with: typed at the start, or Google's on linking; kept after sign-out.
 */
export function useAccountIdentity() {
  const { data: state } = useBackupState();
  const { data: account } = useLinkedAccount();
  const { profile } = useProfile();
  const email = state?.linkedEmail ?? null;
  return {
    email,
    name:
      profile.displayName?.trim() ||
      (email ? (account?.name ?? state?.linkedName ?? '').trim() : ''),
    photo: email ? (account?.photo ?? state?.linkedPhoto ?? null) : null,
  };
}

/** Start screen: the backup found before the app was stopped, offered again (no Google screen). */
export function useStartBackup(enabled: boolean) {
  return useQuery({
    queryKey: ['backup', 'start'],
    queryFn: () => findStartBackup(),
    enabled,
    gcTime: 0,
    retry: false,
  });
}

/**
 * Drive's newest backup worth restoring, read when `enabled` (linked); else null. Reading Drive can
 * show that this phone's last backup is gone, or its permission: the state and the unsaved flag are
 * then read again, so "Save a copy" or "turn on" appears.
 */
export function useLatestBackup(enabled: boolean) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['backup', 'latest'],
    queryFn: () =>
      findRestorableBackup().finally(() => {
        void qc.invalidateQueries({ queryKey: backupStateKey });
        void qc.invalidateQueries({ queryKey: ['backup', 'unsaved'] });
      }),
    enabled,
    gcTime: 0,
    retry: false,
  });
}

/** Whether this device has data Drive does not have yet (read again each time a screen opens). */
export function useUnsavedChanges(enabled: boolean) {
  return useQuery({
    queryKey: ['backup', 'unsaved'],
    queryFn: () => hasUnsavedChanges(),
    enabled,
    gcTime: 0,
    ...LOCAL,
  });
}

/**
 * Backup state, Drive's newest copy and the unsaved flag all live under ['backup']; linking also
 * keeps the Google name as the profile's display name.
 */
const refreshState = (qc: QueryClient) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['backup'] }),
    qc.invalidateQueries({ queryKey: profileKey }),
  ]);

/** After a restore or merge every screen's data changed: read it all again. */
const refreshAll = (qc: QueryClient) => qc.invalidateQueries();

/**
 * After "Delete account" the phone holds nothing: every cached read goes, and the store gate opens
 * the (new, empty) store again, which sends the app to the start screen.
 */
const afterErase = async (qc: QueryClient) => {
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== storeGateKey[0] });
  useConflictSheet.getState().setDismissed(false);
  await qc.resetQueries({ queryKey: storeGateKey });
};

/** The error key a failed action shows, or null (a cancelled Google screen shows nothing). */
export function backupActionErrorKey(error: unknown): string | null {
  if (!error) return null;
  const code: BackupErrorCode = toBackupError(error).code;
  return code === 'cancelled' ? null : backupErrorKey(code);
}

export function useBackupActions() {
  const qc = useQueryClient();
  const settle = { ...LOCAL, onSettled: () => refreshState(qc) };
  const settleAll = { ...LOCAL, onSettled: () => refreshAll(qc) };
  return {
    link: useMutation({
      mutationFn: () => linkDrive(),
      ...settle,
    }),
    backupNow: useMutation({ mutationFn: () => backupNow(), ...settle }),
    enable: useMutation({ mutationFn: () => enableDrive(), ...settle }),
    unlink: useMutation({ mutationFn: () => unlinkDrive(), ...settle }),
    restore: useMutation({ mutationFn: () => restoreLatest(), ...settleAll }),
    merge: useMutation({ mutationFn: () => mergeWithLatest(), ...settleAll }),
    keepMine: useMutation({ mutationFn: () => keepThisDevice(), ...settle }),
    linkForRestore: useMutation({
      mutationFn: () => linkForRestore(),
      ...settle,
    }),
    deleteAccount: useMutation({
      /** `driveToo`: whether the sheet said that the Drive backups go too. */
      mutationFn: (driveToo: boolean) => deleteAccount(driveToo),
      ...LOCAL,
      onSuccess: () => afterErase(qc),
      // The sheet's text follows the account as it is now.
      onError: () => refreshState(qc),
    }),
  };
}

/**
 * Empties the store's log on leaving the app, so the next start has nothing to read (improvement 9),
 * backs up when linked and something changed (backupService rules), and on
 * coming back tries again a backup that failed for a reason that clears by itself (no internet).
 */
export function useAutoBackup(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        void currentStoreOrNull()?.foldLog();
        void autoBackupIfDue()
          .then(() => refreshState(qc))
          .catch((e: unknown) => reportError('auto-backup', e));
      } else if (next === 'active') {
        void retryOnReturn()
          .then(() => refreshState(qc))
          .catch((e: unknown) => reportError('auto-backup', e));
      }
    });
    return () => sub.remove();
  }, [enabled, qc]);
}

/** "Later" on the conflict sheet hides it until the app is opened again. */
export const useConflictSheet = create<{ dismissed: boolean; setDismissed: (v: boolean) => void }>(
  (set) => ({ dismissed: false, setDismissed: (dismissed) => set({ dismissed }) }),
);
