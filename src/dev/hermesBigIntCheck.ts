import { deriveBalance, type BalanceInput } from '@/lib/balance';
import { formatAmount } from '@/lib/money';

/**
 * 005 D8 harness (research U13): proves `BigInt` balance math and formatting on the device engine.
 * Expected values are literal constants here; Jest (tests/unit/lib/hermesBigIntCheck.test.ts) only
 * keeps them consistent with T022 — it is not evidence of Hermes compatibility. No user data.
 */

export interface HermesBigIntCase {
  name: string;
  expected: string;
  actual: string;
  pass: boolean;
}

const N = 9_007_200;
const BILLION = 1_000_000_000;

function* rows(received: number, extra: number, paid: number): Generator<BalanceInput> {
  for (let i = 0; i < received; i++) yield { direction: 'RECEIVED', amountMinor: BILLION };
  if (extra) yield { direction: 'RECEIVED', amountMinor: extra };
  for (let i = 0; i < paid; i++) yield { direction: 'PAID', amountMinor: BILLION };
}

const show = ({ balanceMinor, status }: { balanceMinor: bigint; status: string }) =>
  `${balanceMinor.toString()} ${status}`;

export function runHermesBigIntCheck(): {
  engine: string;
  pass: boolean;
  cases: HermesBigIntCase[];
} {
  const checks: [string, string, () => string][] = [
    ['sum 9007200 × 10^9', '9007200000000000 positive', () => show(deriveBalance(rows(N, 0, 0)))],
    ['near-cancel', '1 positive', () => show(deriveBalance(rows(N, 1, N)))],
    ['equal totals', '0 settled', () => show(deriveBalance(rows(N, 0, N)))],
    ['format en', '90,071,992,547,409.93', () => formatAmount(9007199254740993n, 'en')],
    ['format ar', '90,071,992,547,409.93', () => formatAmount(9007199254740993n, 'ar')],
  ];
  const cases = checks.map(([name, expected, run]) => {
    let actual: string;
    try {
      actual = run();
    } catch (e) {
      actual = `threw ${String(e)}`;
    }
    return { name, expected, actual, pass: actual === expected };
  });
  const engine = 'HermesInternal' in globalThis ? 'hermes' : 'other';
  return { engine, pass: cases.every((c) => c.pass), cases };
}
