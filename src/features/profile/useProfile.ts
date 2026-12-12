import { useQuery } from '@tanstack/react-query';

import { LOCAL_READ } from '@/features/transactions/queries';
import { DEFAULT_PROFILE, requireCurrentStore } from '@/services/local/localStore';

export const profileKey = ['profile'] as const;

/**
 * The device owner's own settings (display name, currency), kept in the local store. There is no
 * account: until a name is set the home greeting has none, and the currency is EGP.
 */
export function useProfile() {
  const query = useQuery({
    queryKey: profileKey,
    queryFn: () => requireCurrentStore().profile(),
    ...LOCAL_READ,
  });
  return { profile: query.data ?? DEFAULT_PROFILE };
}
