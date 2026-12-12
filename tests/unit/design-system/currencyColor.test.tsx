// Owner rule (2026-12-12): the currency always has the colour of its amount, everywhere.
import type { ReactElement } from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BalanceSummary } from '@/design-system/BalanceSummary';
import { CashFlowSummary } from '@/design-system/CashFlowSummary';
import { OccasionHeroCard } from '@/design-system/OccasionHeroCard';
import { PersonHeroCard } from '@/design-system/PersonHeroCard';
import { PersonRow } from '@/design-system/PersonRow';
import { TransactionRow } from '@/design-system/TransactionRow';
import i18n from '@/i18n';

const mockScheme = jest.fn();
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme(),
}));

const CUR = 'EGP';
const person = { currencyLabel: CUR, transactionCount: 1, lastTransactionDate: '2026-12-12' };
const cases: [string, ReactElement, string[]][] = [
  [
    'CashFlowSummary',
    <CashFlowSummary
      key="c"
      title="Net"
      receivedLabel="Received"
      paidLabel="Paid"
      currencyLabel={CUR}
      receivedMinor={500n}
      paidMinor={300n}
      netMinor={200n}
      direction="userOwes"
      directionLabel="You owe"
    />,
    ['2', '5', '3'],
  ],
  [
    'TransactionRow received',
    <TransactionRow
      key="r"
      personName="A"
      amountMinor={700}
      direction="RECEIVED"
      date="2026-12-12"
      occasionTitle={null}
    />,
    ['7'],
  ],
  [
    'TransactionRow paid',
    <TransactionRow
      key="p"
      personName="A"
      amountMinor={700}
      direction="PAID"
      date="2026-12-12"
      occasionTitle={null}
    />,
    ['7'],
  ],
  ['PersonRow', <PersonRow key="pr" name="A" balanceMinor={700n} status="positive" />, ['7']],
  [
    'PersonHeroCard',
    <PersonHeroCard key="ph" name="A" balanceMinor={700n} status="positive" {...person} />,
    ['7'],
  ],
  [
    'OccasionHeroCard',
    <OccasionHeroCard key="oh" title="A" type="wedding" totalMinor={700n} {...person} />,
    ['7'],
  ],
  [
    'BalanceSummary',
    <BalanceSummary key="bs" balanceMinor={700n} status="negative" currencyLabel={CUR} />,
    ['7'],
  ],
];

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

describe.each(['light', 'dark'])('%s', (scheme) => {
  test.each(cases)('%s', (_name, element, amounts) => {
    mockScheme.mockReturnValue(scheme);
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(element);
    });
    const texts = tree.root.findAllByType(Text);
    const color = (n: (typeof texts)[number]) => StyleSheet.flatten(n.props.style).color;
    const currencies = texts.filter((n) => n.props.children === CUR);
    expect(currencies).toHaveLength(amounts.length);
    currencies.forEach((currency, i) => {
      // The amount is the text right before its currency.
      const amount = texts[texts.indexOf(currency) - 1];
      expect(amount.props.children).toBe(amounts[i]);
      expect(color(currency)).toBe(color(amount));
    });
    act(() => tree.unmount());
  });
});
