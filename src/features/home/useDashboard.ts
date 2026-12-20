import { useCallback } from 'react';

import { useBalances } from '@/features/transactions/useBalances';
import { useRecentTransactions } from '@/features/transactions/useTransactions';

/**
 * Home read path (008): balances from the shared `useBalances()` hook, plus the recent
 * transactions from their own page (the newest five). Home used to load the whole transactions
 * list and slice five off it; the tab screens now page in SQL too (search, filters and counts
 * run in SQL, see `usePersonsPage` and its siblings). Reads only: no mutation, no sync call.
 */
export function useDashboard() {
  const { transactions: recent, loading: txLoading, error, retry: retryTx } =
    useRecentTransactions();
  const {
    owedToMe,
    iOwe,
    net,
    loading: balancesLoading,
    error: balancesError,
    retry: retryBalances,
  } = useBalances();
  const retry = useCallback(() => {
    retryTx();
    retryBalances();
  }, [retryTx, retryBalances]);

  return {
    loading: txLoading || balancesLoading,
    error: error ?? (balancesError ? 'errors.generic' : null),
    retry,
    owedToMe,
    iOwe,
    net,
    recent,
  };
}
