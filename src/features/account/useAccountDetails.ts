import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { authSessionQueryOptions, useAuth } from '@/features/auth/useAuth';
import * as authRepository from '@/services/auth/authRepository';
import { currentStoreOrNull } from '@/services/local/accountStore';
import type { Profile } from '@/types/auth';

import { signInMethodsOf } from './signInMethods';

/**
 * 012 research R6: the confirmed email, a pending email change and the sign-in methods for the
 * Account screen. When the repository synced `profiles.email` to the confirmed address, the new
 * profile goes into the session cache and the local store's cached profile. Nothing from
 * `pendingEmail` is ever written anywhere (owner 2026-12-10).
 */
export function useAccountDetails() {
  const queryClient = useQueryClient();
  const { userId, profile } = useAuth();
  const query = useQuery({
    queryKey: ['auth', 'accountDetails', userId] as const,
    queryFn: () => authRepository.getAccountDetails(profile!),
    enabled: userId !== null && profile !== null,
    // Offline it answers from the stored session, so it must run even without a connection.
    networkMode: 'always',
    retry: false,
  });

  const synced = query.data?.profile;
  useEffect(() => {
    if (synced) void storeProfile(queryClient, synced);
  }, [queryClient, synced]);

  const details = query.data;
  return {
    email: details?.email ?? profile?.email ?? '',
    pendingEmail: details?.pendingEmail ?? null,
    signInMethods: signInMethodsOf(details?.user),
    loaded: details !== undefined,
    /** The details could not be read (e.g. the session was rejected): nothing is known. */
    failed: query.isError,
  };
}

/** Puts a server-confirmed profile into the session cache and the local store (FR-013, FR-018). */
export async function storeProfile(
  queryClient: ReturnType<typeof useQueryClient>,
  profile: Profile,
) {
  queryClient.setQueryData(authSessionQueryOptions.queryKey, (previous) =>
    previous && previous.profile ? { ...previous, profile } : previous,
  );
  await currentStoreOrNull()?.setProfile(profile);
}
