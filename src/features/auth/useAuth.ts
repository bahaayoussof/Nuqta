import { useCallback, useEffect, useState } from 'react';

import * as authRepository from '@/services/auth/authRepository';
import type { Profile } from '@/types/auth';

interface AuthState {
  session: NonNullable<Awaited<ReturnType<typeof authRepository.getSession>>>['session'] | null;
  profile: Profile | null;
  loading: boolean;
}

/** Wraps `getSession()`; exposes `session`/`profile`/`loading` to the route guard and screens. */
export function useAuth() {
  const [state, setState] = useState<AuthState>({ session: null, profile: null, loading: true });

  const refresh = useCallback(async () => {
    setState((current) => ({ ...current, loading: true }));
    const result = await authRepository.getSession();
    setState({ session: result?.session ?? null, profile: result?.profile ?? null, loading: false });
  }, []);

  // Mount-time load is intentionally not `refresh()` called from the effect: `refresh` sets
  // state synchronously (before its first `await`), and an Effect invoking a function that does
  // that trips `react-hooks/set-state-in-effect` ("calling setState directly within an effect").
  // The rule's own guidance is to synchronize with the external system and call setState only in
  // a callback once that system responds — this is that shape: the effect owns its own fetch,
  // gated by an `ignore` flag, and only calls setState after the awaited result comes back.
  useEffect(() => {
    let ignore = false;

    authRepository.getSession().then((result) => {
      if (ignore) return;
      setState({ session: result?.session ?? null, profile: result?.profile ?? null, loading: false });
    });

    return () => {
      ignore = true;
    };
  }, []);

  return { ...state, refresh };
}

export default useAuth;
