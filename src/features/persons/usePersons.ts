import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import {
  invalidateTransactionNames,
  LOCAL_READ,
  transactionsKeys,
  personHistoryQueryOptions,
  personSummaryQueryOptions,
} from '@/features/transactions/queries';
import { type PersonBalances } from '@/features/transactions/useBalances';
import { useTapLock } from '@/hooks/useTapLock';
import { deriveBalance, type BalanceStatus } from '@/lib/balance';
import { invalidStoredPhones } from '@/lib/phone';
import { type HistoryOrder, LIST_PAGE_SIZE } from '@/services/db/localStore';
import * as personsRepository from '@/services/persons/personsRepository';
import type { Person, PersonInput } from '@/types/persons';

import type { BalanceFilter } from './search';

/** TanStack Query keys for persons (research R14). Every persons mutation invalidates `all`. */
export const personsKeys = {
  all: ['persons'] as const,
  list: ['persons', 'list'] as const,
  /** Every Persons tab page, whatever the search and filter. */
  pages: ['persons', 'page'] as const,
  page: (params: { query: string; filter: BalanceFilter }) => ['persons', 'page', params] as const,
  counts: ['persons', 'counts'] as const,
  detail: (id: string) => ['persons', 'detail', id] as const,
};

export const personsMutationKeys = {
  save: ['persons', 'save'] as const,
  archive: ['persons', 'archive'] as const,
};

export type { PersonBalances };

const NO_BALANCE = deriveBalance([]);

export interface PersonListItem extends Person {
  balanceMinor: bigint;
  status: BalanceStatus;
}

/** Alphabetical for the active language (DESIGN.md §27 `مرتبة أبجدياً`), each with its derived balance. */
// One collator per language: `localeCompare(…, language)` builds one per comparison, which took
// ~2 s for 420 names on a phone (SC-002).
let collator: { language: string; compare: (a: string, b: string) => number } | null = null;

function compareNames(language: string) {
  if (collator?.language !== language) {
    collator = { language, compare: new Intl.Collator(language).compare };
  }
  return collator.compare;
}

/** Alphabetical for the active language, as the forms' person picker lists them. */
export function sortPersonsByName(persons: readonly Person[], language: string): Person[] {
  const compare = compareNames(language);
  return [...persons].sort((a, b) => compare(a.name, b.name));
}

export function toPersonListItems(
  persons: Person[],
  language: string,
  balances: PersonBalances = new Map(),
): PersonListItem[] {
  return sortPersonsByName(persons, language).map((person) => ({
    ...person,
    ...(balances.get(person.id) ?? NO_BALANCE),
  }));
}

// 004: reads and writes hit the local store, so TanStack's online detection never pauses them.
export const personDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: personsKeys.detail(id),
    queryFn: () => personsRepository.getPerson(id),
    ...LOCAL_READ,
  });

let invalidPhonesReported = false;

/**
 * One-time report (dev builds, once per run): stored phones that fail validation, to fix by hand
 * on Edit Person. Nothing is rewritten here. It prints ids only, never a name or a number.
 */
function reportInvalidPhones(persons: Person[]): Person[] {
  if (!__DEV__ || invalidPhonesReported || process.env.NODE_ENV === 'test') return persons;
  invalidPhonesReported = true;
  const invalid = invalidStoredPhones(persons);
  if (invalid.length > 0) {
    console.warn(
      `Phone check: ${invalid.length} stored number(s) fail validation:\n` +
        invalid.map((p) => `- ${p.id}`).join('\n'),
    );
  }
  return persons;
}

export const personsListQueryOptions = queryOptions({
  queryKey: personsKeys.list,
  queryFn: () => personsRepository.listActivePersons().then(reportInvalidPhones),
  // Failures surface at once; retrying is the user's explicit action (same as the session check).
  ...LOCAL_READ,
});

/**
 * The Persons tab page: SQL-paged persons for one search + balance filter, in normalized-name
 * order. The next offset comes from the matching total, so a full last page costs no empty
 * fetch.
 */
export const personsPageQueryOptions = (params: { query: string; filter: BalanceFilter }) =>
  infiniteQueryOptions({
    queryKey: personsKeys.page(params),
    queryFn: ({ pageParam }) =>
      personsRepository.listPersonsPage({
        query: params.query,
        status: params.filter,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.length * LIST_PAGE_SIZE;
      return loaded < lastPage.total ? loaded : undefined;
    },
    // A new search or filter keeps the rows (and the chips) on screen until its first page
    // lands, instead of a spinner on every keystroke or chip tap.
    placeholderData: keepPreviousData,
    ...LOCAL_READ,
  });

/** Persons chip counts over every active person (not narrowed by search). */
export const personsCountsQueryOptions = queryOptions({
  queryKey: personsKeys.counts,
  queryFn: () => personsRepository.countPersonsByStatus(),
  ...LOCAL_READ,
});

export type PersonsErrorKey = 'errors.generic' | 'errors.notFound' | 'errors.storageFull';

/** Maps a failed persons call to its `persons`-namespace copy (contracts/persons-service.md). */
export function personsErrorKey(error: unknown): PersonsErrorKey {
  const category =
    error instanceof personsRepository.PersonsRepositoryError ? error.category : null;
  if (category === 'not_found') return 'errors.notFound';
  if (category === 'storage_full') return 'errors.storageFull';
  return 'errors.generic';
}

/**
 * Saved locally: refresh every persons query. 005: transaction lists and details show person
 * names, so they refresh too.
 */
function afterLocalWrite(queryClient: QueryClient) {
  void invalidateTransactionNames(queryClient);
  return queryClient.invalidateQueries({ queryKey: personsKeys.all });
}

export interface SavePersonVariables {
  id?: string;
  input: PersonInput;
}

/** Create (no `id`) or update. Invalidates every persons query so all screens show the change (FR-014). */
export function savePersonMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: personsMutationKeys.save,
    mutationFn: ({ id, input }: SavePersonVariables) =>
      id ? personsRepository.updatePerson(id, input) : personsRepository.createPerson(input),
    onSuccess: () => {
      // Not returned: the screen closes without waiting for every list to read again.
      void afterLocalWrite(queryClient);
    },
    networkMode: 'always' as const,
  };
}

type PersonsPage = Awaited<ReturnType<typeof personsRepository.listPersonsPage>>;

/** A Persons tab cache with one person taken out of every page that holds them. */
export function withoutPerson(
  data: InfiniteData<PersonsPage, number>,
  id: string,
): InfiniteData<PersonsPage, number> {
  if (!data.pages.some((page) => page.items.some((p) => p.id === id))) return data;
  return {
    ...data,
    // Every page carries the same total (one match fewer now).
    pages: data.pages.map((page) => ({
      items: page.items.filter((p) => p.id !== id),
      total: Math.max(0, page.total - 1),
    })),
  };
}

export interface DeletePersonVariables {
  id: string;
}

/**
 * Deletes a person for good, with their transactions. The person leaves the cached Persons list
 * at once (the screen the user lands on), then the persons and transactions queries (lists,
 * balances, occasion totals) refresh in the background: the sheet closes as soon as the delete is
 * saved, instead of waiting for every query of the app (backup, profile, settings…) to load again.
 */
export function archivePersonMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: personsMutationKeys.archive,
    mutationFn: ({ id }: DeletePersonVariables) => personsRepository.archivePerson(id),
    onSuccess: (_: void, { id }: DeletePersonVariables) => {
      queryClient.setQueryData<Person[]>(personsKeys.list, (list) =>
        list?.filter((person) => person.id !== id),
      );
      // The Persons tab reads its SQL pages, not the list: the person leaves every cached page at
      // once too (the refetch below brings the pages and totals back in line).
      queryClient.setQueriesData<InfiniteData<PersonsPage, number>>(
        { queryKey: personsKeys.pages },
        (data) => data && withoutPerson(data, id),
      );
      // Not returned: the caller's onSuccess (leaving the screen) doesn't wait for the refetch.
      void queryClient.invalidateQueries({ queryKey: personsKeys.all });
      void queryClient.invalidateQueries({ queryKey: transactionsKeys.all });
      // Their transactions go too, so each occasion's transaction count on the Occasions tab
      // changes (the key is spelled out: useOccasions imports this module).
      void queryClient.invalidateQueries({ queryKey: ['occasions', 'page'] });
    },
    networkMode: 'always' as const,
  };
}

/**
 * Active persons, alphabetical, for the transaction forms' person picker. No balances (audit Jan
 * 1, N2): the picker shows none, and waiting for every person's sum held the form back on a big
 * notebook. The Persons tab reads its own SQL pages (`usePersonsPage`).
 */
export function usePersons() {
  const { i18n } = useTranslation();
  const query = useQuery(personsListQueryOptions);
  const { refetch, data } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  const persons = useMemo(
    () => (data ? sortPersonsByName(data, i18n.language) : []),
    [data, i18n.language],
  );
  return {
    persons,
    loading: query.isPending && !query.isError,
    error: query.isError ? personsErrorKey(query.error) : null,
    retry,
  };
}

/**
 * The Persons tab page: SQL-paged persons for one search + balance filter, the chip counts,
 * and the matching total — the tab never holds more than its loaded pages. The full-list
 * `usePersons` stays for the transaction forms' person picker, which must show everyone.
 */
export function usePersonsPage({ query, filter }: { query: string; filter: BalanceFilter }) {
  const pages = useInfiniteQuery(personsPageQueryOptions({ query, filter }));
  const countsQuery = useQuery(personsCountsQueryOptions);
  const persons = useMemo(
    () => (pages.data?.pages ?? []).flatMap((page) => page.items),
    [pages.data],
  );
  const total = pages.data?.pages[pages.data.pages.length - 1]?.total ?? 0;
  const failed = pages.isError ? pages.error : countsQuery.error;
  const { refetch: refetchPages } = pages;
  const { refetch: refetchCounts } = countsQuery;
  const retry = useCallback(() => {
    void refetchPages();
    void refetchCounts();
  }, [refetchPages, refetchCounts]);
  return {
    persons,
    counts: countsQuery.data ?? { all: 0, positive: 0, negative: 0, settled: 0 },
    total,
    loading: (pages.isPending || countsQuery.isPending) && failed === null,
    error: failed !== null ? personsErrorKey(failed) : null,
    retry,
    // Never while the pages are refetching (after a save, or a new search or filter): a next
    // page read against changed data would skip or repeat rows, and TanStack's default would
    // cancel that refetch and keep the stale pages.
    fetchNextPage: () => {
      if (pages.hasNextPage && !pages.isFetching)
        void pages.fetchNextPage({ cancelRefetch: false });
    },
    hasMore: pages.hasNextPage ?? false,
    isFetchingNextPage: pages.isFetchingNextPage,
  };
}

/**
 * One person (active or archived) for Person Details / Edit, with their active transactions a
 * page at a time in the picked order (history), and the count and sums of all of them, summed in
 * SQL (audit Jan 1, M3): opening a person with hundreds of transactions reads one page.
 */
export function usePerson(id: string, order: HistoryOrder = 'newest') {
  const query = useQuery(personDetailQueryOptions(id));
  const summaryQuery = useQuery(personSummaryQueryOptions(id));
  const history = useInfiniteQuery(personHistoryQueryOptions(id, order));
  const { refetch } = query;
  const { refetch: refetchHistory } = history;
  const { refetch: refetchSummary } = summaryQuery;
  const retry = useCallback(() => void refetch(), [refetch]);
  const retryTransactions = useCallback(() => {
    void refetchHistory();
    void refetchSummary();
  }, [refetchHistory, refetchSummary]);
  const transactions = useMemo(
    () => (history.data?.pages ?? []).flatMap((page) => page.items),
    [history.data],
  );
  const historyFailed = history.isError && history.data === undefined;
  const summaryFailed = summaryQuery.isError && summaryQuery.data === undefined;
  return {
    person: query.data ?? null,
    /** The pages read so far, in the picked order. */
    transactions,
    /** Every active transaction of theirs: how many, and what was received and paid. */
    summary: summaryQuery.data ?? null,
    // Never read, so an empty `transactions` doesn't mean "none" (audit Dec 24, #24).
    transactionsFailed: historyFailed || summaryFailed,
    retryTransactions,
    loading:
      (query.isPending ||
        (history.isPending && !history.isError) ||
        (summaryQuery.isPending && !summaryQuery.isError)) &&
      !query.isError,
    error: query.isError ? personsErrorKey(query.error) : null,
    retry,
    // Never while the history is refetching (after a save): a next page read against changed data
    // would skip or repeat rows.
    fetchMore: () => {
      if (history.hasNextPage && !history.isFetching)
        void history.fetchNextPage({ cancelRefetch: false });
    },
  };
}

/**
 * Add (no `id`) or Edit Person use case: save, then return to where the user came from. A
 * `not_found` edit (archived meanwhile) surfaces `errors.notFound`; the screen offers the way
 * back to the list. One tap sequence saves once (FR-016). A screen that stays open after a save
 * (`onSaved`) calls `unlock` when it shows the form again.
 */
export function useSavePerson(id?: string, onSaved?: (person: Person) => void) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const mutation = useMutation(savePersonMutationOptions(queryClient));
  const { isPending, mutate } = mutation;
  const lock = useTapLock();

  const save = useCallback(
    (input: PersonInput) =>
      lock.run(() =>
        mutate(
          { id, input },
          {
            onSuccess: (person) => (onSaved ? onSaved(person) : router.back()),
            onError: lock.release,
          },
        ),
      ),
    [id, lock, mutate, onSaved, router],
  );

  return {
    save,
    unlock: lock.release,
    saving: isPending,
    errorKey: mutation.isError ? personsErrorKey(mutation.error) : null,
  };
}

/**
 * Delete a person for good, with their transactions: on success the list drops them and the user
 * lands on the Persons tab.
 */
export function useArchivePerson(id: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const mutation = useMutation(archivePersonMutationOptions(queryClient));
  const { isPending, mutate, reset } = mutation;
  const lock = useTapLock();

  const archive = useCallback(
    () =>
      lock.run(() =>
        mutate(
          { id },
          { onSuccess: () => router.dismissTo('/persons' as Href), onError: lock.release },
        ),
      ),
    [id, lock, mutate, router],
  );

  return {
    archive,
    archiving: isPending,
    errorKey: mutation.isError ? personsErrorKey(mutation.error) : null,
    reset,
  };
}
