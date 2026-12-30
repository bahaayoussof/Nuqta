import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { LOCAL_READ } from '@/features/transactions/queries';
import { DEFAULT_PROFILE, openLocalStore } from '@/services/db/localStore';

export const profileKey = ['profile'] as const;

/**
 * The device owner's own settings (display name, currency), kept in the local store. There is no
 * account: until a name is set the home greeting has none, and the currency is EGP.
 */
export function useProfile() {
  const query = useQuery({
    queryKey: profileKey,
    queryFn: async () => (await openLocalStore()).profile(),
    ...LOCAL_READ,
  });
  return { profile: query.data ?? DEFAULT_PROFILE, loading: query.isPending };
}

/** Saves the display name Home greets with; Home and the account screen read it again. */
export function useSetDisplayName() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (displayName: string) => {
      const store = await openLocalStore();
      await store.setProfile({ ...(await store.profile()), displayName });
    },
    networkMode: 'always',
    onSettled: () => qc.invalidateQueries({ queryKey: profileKey }),
  });
}
