import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { editCapabilities } from './signInMethods';
import { useAccountDetails } from './useAccountDetails';

/**
 * 012 FR-014 / FR-021 (Codex P2 on PR #33): the email and password routes can be opened directly,
 * not only from the card's chip. `ready` is true only once the account's sign-in methods are known
 * AND allow the edit, so the form (and its save button) is not rendered before then. An account
 * that may not make the edit, or whose details cannot be read, goes straight back.
 */
export function useEditGate(field: 'email' | 'password') {
  const router = useRouter();
  const details = useAccountDetails();
  const allowed = editCapabilities(details.signInMethods)[field].kind === 'edit';
  const refused = details.failed || (details.loaded && !allowed);

  useEffect(() => {
    if (refused) router.back();
  }, [refused, router]);

  return { ...details, ready: details.loaded && allowed };
}
