import { deriveBalance } from '@/lib/balance';

/** T006 — balance = total_received − total_paid (specs/domain-model.md), integer minor units. */

describe('deriveBalance', () => {
  it('no transactions → 0, settled', () => {
    expect(deriveBalance([])).toEqual({ balanceMinor: 0, status: 'settled' });
  });

  it('all received → positive', () => {
    expect(
      deriveBalance([
        { direction: 'RECEIVED', amountMinor: 50000 },
        { direction: 'RECEIVED', amountMinor: 25050 },
      ]),
    ).toEqual({ balanceMinor: 75050, status: 'positive' });
  });

  it('all paid → negative', () => {
    expect(deriveBalance([{ direction: 'PAID', amountMinor: 120000 }])).toEqual({
      balanceMinor: -120000,
      status: 'negative',
    });
  });

  it('mixed: received more → positive, paid more → negative', () => {
    expect(
      deriveBalance([
        { direction: 'RECEIVED', amountMinor: 100000 },
        { direction: 'PAID', amountMinor: 50000 },
      ]),
    ).toEqual({ balanceMinor: 50000, status: 'positive' });
    expect(
      deriveBalance([
        { direction: 'RECEIVED', amountMinor: 10000 },
        { direction: 'PAID', amountMinor: 35000 },
      ]),
    ).toEqual({ balanceMinor: -25000, status: 'negative' });
  });

  it('exactly equal → 0, settled', () => {
    expect(
      deriveBalance([
        { direction: 'RECEIVED', amountMinor: 150000 },
        { direction: 'PAID', amountMinor: 150000 },
      ]),
    ).toEqual({ balanceMinor: 0, status: 'settled' });
  });

  it('stays an exact integer (no float drift: 10 + 20 minor units)', () => {
    const { balanceMinor } = deriveBalance([
      { direction: 'RECEIVED', amountMinor: 10 },
      { direction: 'RECEIVED', amountMinor: 20 },
    ]);
    expect(balanceMinor).toBe(30);
    expect(Number.isInteger(balanceMinor)).toBe(true);
  });
});
