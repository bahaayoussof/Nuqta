import { useMutation } from '@tanstack/react-query';

import * as authRepository from '@/services/auth/authRepository';

export type ForgotPasswordErrorKey = 'forgotPassword.errors.network' | 'forgotPassword.errors.generic';

/** Only "could not send" failures exist: the answer never depends on the email (FR-025). */
export function forgotPasswordErrorKey(error: unknown): ForgotPasswordErrorKey {
  return error instanceof authRepository.AuthRepositoryError && error.category === 'network'
    ? 'forgotPassword.errors.network'
    : 'forgotPassword.errors.generic';
}

export type ResetPasswordErrorKey =
  | 'resetPassword.errors.linkExpired'
  | 'resetPassword.errors.weakPassword'
  | 'resetPassword.errors.network'
  | 'resetPassword.errors.generic';

export function resetPasswordErrorKey(error: unknown): ResetPasswordErrorKey {
  const category = error instanceof authRepository.AuthRepositoryError ? error.category : null;
  if (category === 'link_expired_or_used') {
    return 'resetPassword.errors.linkExpired';
  }
  if (category === 'weak_password') {
    return 'resetPassword.errors.weakPassword';
  }
  if (category === 'network') {
    return 'resetPassword.errors.network';
  }
  return 'resetPassword.errors.generic';
}

/** Password recovery use case (US4): the reset-email request and the new-password completion. */
export function usePasswordReset() {
  const request = useMutation({ mutationFn: authRepository.requestPasswordReset });
  const complete = useMutation({ mutationFn: authRepository.completePasswordReset });

  return {
    requestReset: request.mutate,
    requesting: request.isPending,
    requested: request.isSuccess,
    requestErrorKey: request.isError ? forgotPasswordErrorKey(request.error) : null,
    completeReset: complete.mutate,
    completing: complete.isPending,
    completed: complete.isSuccess,
    completeErrorKey: complete.isError ? resetPasswordErrorKey(complete.error) : null,
  };
}

export default usePasswordReset;
