import { MutationCache } from '@tanstack/react-query';

/**
 * Debug builds only: `EXPO_PUBLIC_TEST_BUTTON_LOADING=1` makes every save, delete, link and
 * restore wait 5 seconds before it starts, so that a button's loading state can be looked at.
 */
const HOLD_MS = __DEV__ && process.env.EXPO_PUBLIC_TEST_BUTTON_LOADING === '1' ? 5000 : 0;

export const slowMutationCache = (): MutationCache | undefined =>
  HOLD_MS
    ? new MutationCache({
        onMutate: () => new Promise<void>((resolve) => setTimeout(resolve, HOLD_MS)),
      })
    : undefined;
