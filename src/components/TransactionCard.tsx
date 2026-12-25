import { RowCard } from './RowCard';
import { TransactionRow, type TransactionRowProps } from './TransactionRow';

/** A transaction in its own card: the history of Person and Occasion details. */
export function TransactionCard(props: TransactionRowProps) {
  return (
    <RowCard>
      <TransactionRow {...props} />
    </RowCard>
  );
}
