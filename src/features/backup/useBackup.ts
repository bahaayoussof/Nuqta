import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import {
  autoBackupIfDue,
  backupNow,
  findLatestBackup,
  getBackupState,
  keepThisDevice,
  linkDrive,
  linkForRestore,
  mergeWithLatest,
  restoreLatest,
  unlinkDrive,
} from '@/services/backup/backupService';
import { type BackupErrorCode, backupErrorKey, toBackupError } from '@/services/backup/errors';

export const backupStateKey = ['backup', 'state'] as const;

const LOCAL = { networkMode: 'always' } as const;

export function useBackupState() {
  return useQuery({ queryKey: backupStateKey, queryFn: getBackupState, ...LOCAL });
}

/** Drive's newest backup, read when `enabled` (before a restore is confirmed). */
export function useLatestBackup(enabled: boolean) {
  return useQuery({
    queryKey: ['backup', 'latest'],
    queryFn: () => findLatestBackup(),
    enabled,
    gcTime: 0,
    retry: false,
  });
}

const refreshState = (qc: QueryClient) => qc.invalidateQueries({ queryKey: backupStateKey });

/** After a restore or merge every screen's data changed: read it all again. */
const refreshAll = (qc: QueryClient) => qc.invalidateQueries();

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
    link: useMutation({ mutationFn: () => linkDrive(), ...settle }),
    backupNow: useMutation({ mutationFn: () => backupNow(), ...settle }),
    unlink: useMutation({ mutationFn: () => unlinkDrive(), ...settle }),
    restore: useMutation({ mutationFn: () => restoreLatest(), ...settleAll }),
    merge: useMutation({ mutationFn: () => mergeWithLatest(), ...settleAll }),
    keepMine: useMutation({ mutationFn: () => keepThisDevice(), ...settle }),
    linkForRestore: useMutation({ mutationFn: () => linkForRestore(), ...settle }),
  };
}

/** Backs up on leaving the app when linked and something changed (backupService rules). */
export function useAutoBackup(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        void autoBackupIfDue().then(() => refreshState(qc));
      }
    });
    return () => sub.remove();
  }, [enabled, qc]);
}

/** "Later" on the conflict sheet hides it until the app is opened again. */
export const useConflictSheet = create<{ dismissed: boolean; setDismissed: (v: boolean) => void }>(
  (set) => ({ dismissed: false, setDismissed: (dismissed) => set({ dismissed }) }),
);
