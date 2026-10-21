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
 * from transactions — never stored or edited.
 */
export function deriveBalance(items: readonly BalanceInput[]): {
  balanceMinor: number;
  status: BalanceStatus;
} {
  let balanceMinor = 0;
  for (const { direction, amountMinor } of items) {
    balanceMinor += direction === 'RECEIVED' ? amountMinor : -amountMinor;
  }
  const status = balanceMinor > 0 ? 'positive' : balanceMinor < 0 ? 'negative' : 'settled';
  return { balanceMinor, status };
}
