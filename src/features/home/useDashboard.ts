import { useMemo } from 'react';

import { useTransactions } from '@/features/transactions/useTransactions';

import { todayIso } from '@/lib/dates';

import { monthlyTotals, summarizeCashFlow } from './cashFlow';

/**
 * Home read path (008): derived over the Transactions tab's cached list (same query key). Reads
 * only: no mutation, no sync call.
 */
export function useDashboard() {
  const { transactions, loading, error, retry } = useTransactions();
  const summary = useMemo(() => summarizeCashFlow(transactions), [transactions]);
  // The list is already newest date, then newest created (Transactions-tab order): no re-sort.
  const recent = transactions.slice(0, 5);
  // ponytail: `todayIso()` is read when the list changes, not at midnight; a Home left open across
  // a month edge shows the old window until the next data change or remount.
  const months = useMemo(() => monthlyTotals(transactions, todayIso()), [transactions]);
  return { loading, error, retry, transactions, summary, recent, months };
}
