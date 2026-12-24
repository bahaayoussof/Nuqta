/** A transaction's sign is its direction; the amount is always a positive integer of minor units. */
export type Direction = 'RECEIVED' | 'PAID';

export interface BalanceInput {
  direction: Direction;
  amountMinor: number;
}

export type BalanceStatus = 'positive' | 'negative' | 'settled';

/**
 * The authoritative balance formula (specs/domain-model.md, Constitution III):
 * `balance = total_received − total_paid`, in integer minor units. Balances are always derived
 * from transactions — never stored or edited. 005 (research R9, U13): accumulated in `BigInt`, so
 * the result is exact for any number of transactions. Never convert it with `Number(...)` and
 * never JSON-serialize it; compare with `0n`, display only through `formatAmount`.
 */
export function deriveBalanceFromTotals(
  receivedMinor: bigint,
  paidMinor: bigint,
): {
  balanceMinor: bigint;
  status: BalanceStatus;
} {
  const balanceMinor = receivedMinor - paidMinor;
  const status = balanceMinor > 0n ? 'positive' : balanceMinor < 0n ? 'negative' : 'settled';
  return { balanceMinor, status };
}

/** What was received and what was paid, each as its own total (a person's عليك and ليك). */
export function deriveTotals(items: Iterable<BalanceInput>): {
  receivedMinor: bigint;
  paidMinor: bigint;
} {
  let receivedMinor = 0n;
  let paidMinor = 0n;
  for (const { direction, amountMinor } of items) {
    const amount = BigInt(amountMinor);
    if (direction === 'RECEIVED') receivedMinor += amount;
    else paidMinor += amount;
  }
  return { receivedMinor, paidMinor };
}

export function deriveBalance(items: Iterable<BalanceInput>): {
  balanceMinor: bigint;
  status: BalanceStatus;
} {
  const { receivedMinor, paidMinor } = deriveTotals(items);
  return deriveBalanceFromTotals(receivedMinor, paidMinor);
}
