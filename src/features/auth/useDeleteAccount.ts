import {
  CryptoDigestAlgorithm,
  digestStringAsync,
  getRandomBytes,
  randomUUID,
} from 'expo-crypto';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { create } from 'zustand';

import * as authRepository from '@/services/auth/authRepository';
import { type AccountStore, currentStoreOrNull } from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

import { useDeletionNotices } from '@/features/sync/useDeletionCheck';

import { authSessionQueryOptions, forgetSignedInUser } from './useAuth';

/** FR-025: no connection → the `sync` namespace's needs-connection copy; else the 001 failure copy. */
export function deleteAccountErrorKey(error: unknown) {
  return error instanceof authRepository.AuthRepositoryError && error.category === 'network'
    ? 'sync:errors.needsConnection'
    : 'sync:deletion.pending'; // ADR-025: only `not_completed` proves the deletion failed
}

/** backend-api §B5 client values. A retry reuses the stored request: the server treats it as one. */
async function deletionRequestFor(store: AccountStore | null) {
  const stored = await store?.deletionRequest();
  const request = stored ?? {
    requestId: randomUUID(),
    secret: Array.from(getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join(''),
  };
  const verifier = await digestStringAsync(CryptoDigestAlgorithm.SHA256, request.secret);
  return { ...request, verifier };
}

/**
 * Transient UI state (Zustand): set when a deletion succeeded, so Welcome — where the guards send
 * the user next — can confirm it with a Toast. Welcome clears it when it unmounts.
 */
export const useAccountDeletedNotice = create<{ visible: boolean; setVisible: (visible: boolean) => void }>(
  (set) => ({ visible: false, setVisible: (visible) => set({ visible }) }),
);

/**
 * Deletion itself (US7). Only after the server confirmed it does the app forget the user: the
 * session entry becomes "signed out" (the guards route to Welcome, FR-016) and every other cached
 * query is dropped. A failure removes nothing — the data and the session stay; only sync stays paused.
 */
export function deleteAccountMutationOptions(queryClient: QueryClient) {
  return {
    mutationFn: async () => {
      // 004 FR-025: opened without a usable session (offline / sync paused) → online-only action
      // is refused before any request.
      if (queryClient.getQueryData(authSessionQueryOptions.queryKey)?.session === null) {
        throw new authRepository.AuthRepositoryError('network');
      }
      // `deleteAccount()` signs out inside the call, so sync is paused before it: no send can
      // start while the identity goes away (a response in flight is dropped by the engine).
      // ADR-025: once the request is sent, a failure is no proof the account still exists — the
      // response may be lost after the server deleted it, and `401` also answers a user that is
      // already gone. So sync stays `deletion_pending` (it escalates an `auth_required` pause)
      // until the ADR-025 status check resolves it (T047/T063); local use continues.
      // No queued change is sent first (FR-028): the pause is durable before the request leaves.
      const store = currentStoreOrNull();
      const { verifier, ...request } = await deletionRequestFor(store);
      if (store) {
        await store.beginAccountDeletion(request);
        syncEngine.stop();
      }
      await authRepository.deleteAccount({ requestId: request.requestId, verifier });
    },
    onSuccess: async () => {
      syncEngine.stop();
      const store = currentStoreOrNull();
      if (!store) {
        useAccountDeletedNotice.getState().setVisible(true);
        forgetSignedInUser(queryClient);
        return;
      }
      // T047: confirmed. Nothing is removed before the user's choice; the app stays open locally.
      await store.markAccountDeleted();
      queryClient.setQueryData(
        authSessionQueryOptions.queryKey,
        (data) => data && { ...data, session: null },
      );
      useDeletionNotices.getState().set({ confirmed: true });
    },
  };
}

/**
 * Account-deletion use case: the in-app confirmation is the only gate (FR-014 — no
 * re-authentication of any kind). `requestDeletion` opens the confirmation, `cancel` closes it with
 * nothing deleted, `confirm` runs the deletion.
 */
export function useDeleteAccount() {
  const [confirming, setConfirming] = useState(false);
  const deletion = useMutation(deleteAccountMutationOptions(useQueryClient()));

  return {
    confirming,
    requestDeletion: () => {
      deletion.reset();
      setConfirming(true);
    },
    cancel: () => setConfirming(false),
    confirm: () => deletion.mutate(undefined, { onSettled: () => setConfirming(false) }),
    deleting: deletion.isPending,
    failed: deletion.isError,
    errorKey: deleteAccountErrorKey(deletion.error),
  };
}

export default useDeleteAccount;
