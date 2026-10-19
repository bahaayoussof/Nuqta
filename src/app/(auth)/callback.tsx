import { Redirect } from 'expo-router';

import { useAuth } from '@/features/auth/useAuth';
import { SessionCheckView } from '@/features/auth/SessionCheckView';

/**
 * Deep-link landing route for `nuqta://callback` (plan.md, research.md §Deep-link scheme and
 * redirect URLs). On Android the Google OAuth return reaches this route as well as the browser
 * session. It never exchanges a code: the Google exchange belongs to `signInWithGoogle()`
 * (T027, T041 (a)). While that attempt is in flight it shows the session-check loading state;
 * on success the `(auth)` guard moves the user into `(app)`, otherwise this returns to Welcome,
 * which shows the attempt's error.
 *
 * Email confirmation and recovery links are handled here by T041/T059.
 */
export default function CallbackScreen() {
  const { signingIn } = useAuth();

  if (signingIn) {
    return <SessionCheckView failed={false} onRetry={() => undefined} />;
  }

  return <Redirect href="/(auth)/welcome" />;
}