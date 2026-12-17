import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { balancesQueryOptions } from '@/features/transactions/queries';
import type { BalanceStatus } from '@/lib/balance';

/** Derived balances by person (`balances()` query; never stored, never serialized). */
export type PersonBalances = ReadonlyMap<string, { balanceMinor: bigint; status: BalanceStatus }>;

export interface BalancesSummary {
  owedToMe: bigint;
  iOwe: bigint;
  net: bigint;
}

const EMPTY_BALANCES: PersonBalances = new Map();

/**
 * Aggregates per-person balances (`balanceMinor = received - paid`):
 * - `owedToMe` (ليك): sum of `-balanceMinor` for every person whose balance is negative (they owe him).
 * - `iOwe` (عليك): sum of `balanceMinor` for every person whose balance is positive (he owes them).
 * - `net` (صافي حسابك): `owedToMe - iOwe`.
 */
export function summarizeBalances(byPerson: PersonBalances): BalancesSummary {
  let owedToMe = 0n;
  let iOwe = 0n;
  for (const { balanceMinor } of byPerson.values()) {
    if (balanceMinor < 0n) {
      owedToMe += -balanceMinor;
    } else if (balanceMinor > 0n) {
      iOwe += balanceMinor;
    }
  }
  return { owedToMe, iOwe, net: owedToMe - iOwe };
}

/**
 * Single shared balances hook for Home and Person screens so they read the exact same
 * per-person calculation and can never disagree.
 */
export function useBalances() {
  const query = useQuery(balancesQueryOptions);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  const summary = useMemo(() => summarizeBalances(query.data ?? EMPTY_BALANCES), [query.data]);

  return {
    ...summary,
    byPerson: query.data ?? null,
    loading: query.isPending && !query.isError,
    error: query.isError ? query.error : null,
    retry,
  };
}
