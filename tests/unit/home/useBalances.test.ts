import { summarizeBalances, type PersonBalances } from '@/features/transactions/useBalances';

describe('summarizeBalances', () => {
  it('aggregates owedToMe (negative balances), iOwe (positive balances), and net', () => {
    const byPerson: PersonBalances = new Map([
      ['p1', { balanceMinor: -340000n, status: 'negative' }], // person owes user 3,400
      ['p2', { balanceMinor: 120000n, status: 'positive' }], // user owes person 1,200
      ['p3', { balanceMinor: 0n, status: 'settled' }],
    ]);

    expect(summarizeBalances(byPerson)).toEqual({
      owedToMe: 340000n,
      iOwe: 120000n,
      net: 220000n,
    });
  });

  it('returns negative net when iOwe exceeds owedToMe', () => {
    const byPerson: PersonBalances = new Map([
      ['p1', { balanceMinor: -120000n, status: 'negative' }],
      ['p2', { balanceMinor: 200000n, status: 'positive' }],
    ]);

    expect(summarizeBalances(byPerson)).toEqual({
      owedToMe: 120000n,
      iOwe: 200000n,
      net: -80000n,
    });
  });

  it('returns zeros for empty map', () => {
    expect(summarizeBalances(new Map())).toEqual({
      owedToMe: 0n,
      iOwe: 0n,
      net: 0n,
    });
  });
});
