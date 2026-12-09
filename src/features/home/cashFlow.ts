import type { Direction } from '@/lib/balance';

/**
 * Home cash flow (008, research R11). Not a person balance: it says who owes whom across all
 * occasions. Received more than paid → the user owes it back ('userOwes'); paid more → people owe
 * the user ('owedToUser'). Exact `bigint` minor units, never converted to `number`.
 */
export type CashFlowDirection = 'userOwes' | 'owedToUser' | 'settled';

export interface CashFlowSummary {
  receivedMinor: bigint;
  paidMinor: bigint;
  netMinor: bigint;
  direction: CashFlowDirection;
}

export function summarizeCashFlow(
  items: Iterable<{ direction: Direction; amountMinor: number }>,
): CashFlowSummary {
  let receivedMinor = 0n;
  let paidMinor = 0n;
  for (const { direction, amountMinor } of items) {
    if (direction === 'RECEIVED') receivedMinor += BigInt(amountMinor);
    else paidMinor += BigInt(amountMinor);
  }
  const netMinor = receivedMinor - paidMinor;
  const direction: CashFlowDirection =
    netMinor > 0n ? 'userOwes' : netMinor < 0n ? 'owedToUser' : 'settled';
  return { receivedMinor, paidMinor, netMinor, direction };
}

export interface MonthTotals {
  year: number;
  month: number;
  receivedMinor: bigint;
  paidMinor: bigint;
}

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

/**
 * Received/paid per calendar month for the `months` months ending with `today`'s, oldest first.
 * Buckets by the `YYYY-MM` prefix of `date` as text (no `Date`, so no time zone moves a day);
 * months with nothing are zeros; anything outside the window, future months included, is ignored.
 */
export function monthlyTotals(
  items: Iterable<{ direction: Direction; amountMinor: number; date: string }>,
  today: string,
  months = 4,
): MonthTotals[] {
  const [todayYear, todayMonth] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const result: MonthTotals[] = [];
  const byKey = new Map<string, MonthTotals>();
  for (let back = months - 1; back >= 0; back -= 1) {
    const index = todayYear * 12 + (todayMonth - 1) - back;
    const entry = {
      year: Math.floor(index / 12),
      month: (index % 12) + 1,
      receivedMinor: 0n,
      paidMinor: 0n,
    };
    result.push(entry);
    byKey.set(monthKey(entry.year, entry.month), entry);
  }
  for (const { direction, amountMinor, date } of items) {
    const entry = byKey.get(date.slice(0, 7));
    if (!entry) continue;
    if (direction === 'RECEIVED') entry.receivedMinor += BigInt(amountMinor);
    else entry.paidMinor += BigInt(amountMinor);
  }
  return result;
}
