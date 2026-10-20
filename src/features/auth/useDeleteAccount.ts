import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { create } from 'zustand';

import * as authRepository from '@/services/auth/authRepository';

import { forgetSignedInUser } from './useAuth';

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
 * query is dropped. A failure changes nothing — the account, its data and the session stay.
 */
export function deleteAccountMutationOptions(queryClient: QueryClient) {
  return {
    mutationFn: () => authRepository.deleteAccount(),
    onSuccess: () => {
      useAccountDeletedNotice.getState().setVisible(true);
      forgetSignedInUser(queryClient);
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
  };
}

export default useDeleteAccount;
