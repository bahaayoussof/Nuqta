import { useCallback, useMemo } from 'react';

import { useBalances } from '@/features/transactions/useBalances';
import { useTransactions } from '@/features/transactions/useTransactions';
import { todayIso } from '@/lib/dates';

import { monthlyTotals } from './cashFlow';

/**
 * Home read path (008): balances from the shared `useBalances()` hook, plus recent transactions
 * and monthly chart buckets from the Transactions cache. Reads only: no mutation, no sync call.
 */
export function useDashboard() {
  const { transactions, loading: txLoading, error, retry: retryTx } = useTransactions();
  const {
    owedToMe,
    iOwe,
    net,
    loading: balancesLoading,
    error: balancesError,
    retry: retryBalances,
  } = useBalances();
  // The list is already newest date, then newest created (Transactions-tab order): no re-sort.
  const recent = transactions.slice(0, 5);
  // ponytail: `todayIso()` is read when the list changes, not at midnight; a Home left open across
  // a month edge shows the old window until the next data change or remount.
  const months = useMemo(() => monthlyTotals(transactions, todayIso()), [transactions]);
  const retry = useCallback(() => {
    retryTx();
    retryBalances();
  }, [retryTx, retryBalances]);

  return {
    loading: txLoading || balancesLoading,
    error: error ?? (balancesError ? 'errors.generic' : null),
    retry,
    transactions,
    owedToMe,
    iOwe,
    net,
    recent,
    months,
  };
}
