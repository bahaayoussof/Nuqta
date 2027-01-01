import {
  useQueryClient,
  type FetchQueryOptions,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useRef } from 'react';

import {
  occasionDetailQueryOptions,
  occasionsListQueryOptions,
} from '@/features/occasions/useOccasions';
import { personDetailQueryOptions, personsListQueryOptions } from '@/features/persons/usePersons';
import {
  occasionHistoryQueryOptions,
  occasionSummaryQueryOptions,
  personHistoryQueryOptions,
  personSummaryQueryOptions,
} from '@/features/transactions/queries';
import { transactionDetailQueryOptions } from '@/features/transactions/useTransactions';

/** The longest a tap waits for the next screen's data before it opens the screen anyway. */
export const OPEN_WAIT_MS = 100;

/** The reads the screen at `href` needs and the cache does not hold yet, started. */
function missingReads(client: QueryClient, href: string): Promise<void>[] {
  const reads: Promise<void>[] = [];
  const read = <TData, TKey extends QueryKey>(
    options: FetchQueryOptions<TData, Error, TData, TKey>,
  ) => {
    const state = client.getQueryState(options.queryKey);
    if (state?.data !== undefined && !state.isInvalidated) return;
    reads.push(client.prefetchQuery(options));
  };
  // A details screen's history: its first page, in the order the screen opens with.
  const readPages = (queryKey: QueryKey, prefetch: () => Promise<void>) => {
    const state = client.getQueryState(queryKey);
    if (state?.data !== undefined && !state.isInvalidated) return;
    reads.push(prefetch());
  };
  // `/kind/id`; a longer path (an edit) or another screen needs nothing here.
  const [, kind, id, more] = href.split('?')[0].split('/');
  if (more !== undefined || id === undefined) return reads;
  if (kind === 'transaction' && id === 'new') {
    // The pickers' lists only: the form shows no balance and no count (audit Jan 1, N2).
    read(personsListQueryOptions);
    read(occasionsListQueryOptions);
  } else if (id === 'new') {
    return reads;
  } else if (kind === 'transaction') {
    read(transactionDetailQueryOptions(id));
  } else if (kind === 'person') {
    read(personDetailQueryOptions(id));
    read(personSummaryQueryOptions(id));
    const history = personHistoryQueryOptions(id);
    readPages(history.queryKey, () => client.prefetchInfiniteQuery(history));
  } else if (kind === 'occasion') {
    read(occasionDetailQueryOptions(id));
    read(occasionSummaryQueryOptions(id));
    const history = occasionHistoryQueryOptions(id);
    readPages(history.queryKey, () => client.prefetchInfiniteQuery(history));
  }
  return reads;
}

/**
 * Opens a screen with its data already read, so it is built once, with its content. Opening first
 * drew a skeleton or a spinner and drew the screen again when the read landed, in the middle of the
 * slide, which stuttered (Zaki, Dec 31). A read slower than `OPEN_WAIT_MS` opens the screen as
 * before, with its skeleton. Taps while one is waiting are ignored.
 */
export function useOpenScreen(): (href: string) => void {
  const router = useRouter();
  const client = useQueryClient();
  const waiting = useRef(false);
  return useCallback(
    (href: string) => {
      if (waiting.current) return;
      const reads = missingReads(client, href);
      if (reads.length === 0) {
        router.push(href as Href);
        return;
      }
      waiting.current = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const tooSlow = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, OPEN_WAIT_MS);
      });
      // A failed read never rejects here: the screen opens and shows its own error and retry.
      void Promise.race([Promise.all(reads), tooSlow]).then(() => {
        clearTimeout(timer);
        waiting.current = false;
        router.push(href as Href);
      });
    },
    [router, client],
  );
}
