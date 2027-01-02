import type { Direction } from '@/types/transactions';

/** A transaction as far as an import can tell two of them apart; `null`: on any date. */
export function recordedKey(
  personId: string,
  direction: Direction,
  amountMinor: number,
  date: string | null,
): string {
  return [personId, direction, amountMinor, date].join('|');
}
