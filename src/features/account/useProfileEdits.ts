import { useMutation, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

import { useAuth } from '@/features/auth/useAuth';
import * as authRepository from '@/services/auth/authRepository';

import { storeProfile } from './useAccountDetails';

/**
 * 012 profile edits (tasks T024/T031, research R9/R10, analysis U2). Online-only: both run through
 * TanStack `useMutation`, so an `invalid_session` reaches the global `handleBackendError` (sync
 * pauses `auth_required`, the session entry becomes session-less) exactly like sign-out and delete.
 * The form additionally shows `account.errors.signInRequired`; nothing is saved.
 */

const category = (error: unknown) =>
  error instanceof authRepository.AuthRepositoryError ? error.category : null;

/** Error copy shared by both edits; `auth` namespace keys or the `sync:` needs-connection key. */
function commonErrorKey(error: unknown) {
  switch (category(error)) {
    case 'network':
      return 'sync:errors.needsConnection';
    case 'invalid_session':
      return 'account.errors.signInRequired';
    default:
      return 'account.errors.notSaved';
  }
}

export function nameEditErrorKey(error: unknown) {
  return commonErrorKey(error);
}

export function passwordChangeErrorKey(error: unknown) {
  switch (category(error)) {
    case 'wrong_current_password':
      return 'account.passwordEdit.errors.wrongCurrent';
    case 'same_password':
      return 'account.passwordEdit.errors.same';
    case 'weak_password':
      return 'signUp.errors.weakPassword';
    default:
      return commonErrorKey(error);
  }
}

export function emailChangeErrorKey(error: unknown) {
  switch (category(error)) {
    case 'email_in_use':
      return 'account.emailEdit.errors.inUse';
    case 'email_invalid':
      return 'signUp.errors.emailInvalid';
    case 'rate_limited':
      return 'account.emailEdit.errors.rateLimited';
    default:
      return commonErrorKey(error);
  }
}

/** Name edit (FR-011–FR-013): the saved profile goes into the session cache and the local store. */
export function useNameEdit() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (name: string) => authRepository.updateDisplayName(name),
    onSuccess: (profile) => storeProfile(queryClient, profile),
  });
  return {
    save: mutation.mutate,
    saving: mutation.isPending,
    errorKey: mutation.isError ? nameEditErrorKey(mutation.error) : null,
    reset: mutation.reset,
  };
}

/** Set by a successful password change; the Account screen shows its toast and clears it (FR-020). */
export const usePasswordChangedNotice = create<{
  pending: boolean;
  set: (pending: boolean) => void;
}>((set) => ({ pending: false, set: (pending) => set({ pending }) }));

/** Password change (FR-019, FR-020): the session stays. */
export function usePasswordChange() {
  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof authRepository.changePassword>[0]) =>
      authRepository.changePassword(input),
    onSuccess: () => usePasswordChangedNotice.getState().set(true),
  });
  return {
    change: mutation.mutate,
    changing: mutation.isPending,
    errorKey: mutation.isError ? passwordChangeErrorKey(mutation.error) : null,
    reset: mutation.reset,
  };
}

/** Set by a successful email-change request; the Account screen shows «sent» once (FR-016). */
export const useEmailSentNotice = create<{ pending: boolean; set: (pending: boolean) => void }>(
  (set) => ({ pending: false, set: (pending) => set({ pending }) }),
);

/**
 * Email change request (FR-014–FR-018). Nothing changes yet: the details query is refetched so the
 * row shows the pending address next to the still-confirmed one. Nothing is written to the session
 * profile or the local store (R6).
 */
export function useEmailChange() {
  const queryClient = useQueryClient();
  const { userId } = useAuth();
  const mutation = useMutation({
    mutationFn: (email: string) => authRepository.requestEmailChange(email),
    onSuccess: async () => {
      useEmailSentNotice.getState().set(true);
      await queryClient.invalidateQueries({ queryKey: ['auth', 'accountDetails', userId] });
    },
  });
  return {
    request: mutation.mutate,
    requesting: mutation.isPending,
    errorKey: mutation.isError ? emailChangeErrorKey(mutation.error) : null,
    reset: mutation.reset,
  };
}
