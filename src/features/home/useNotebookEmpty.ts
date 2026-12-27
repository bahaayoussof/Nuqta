import { useQuery } from '@tanstack/react-query';

import { occasionsCountQueryOptions } from '@/features/occasions/useOccasions';
import { personsCountsQueryOptions } from '@/features/persons/usePersons';
import { transactionsCountsQueryOptions } from '@/features/transactions/queries';

/**
 * True only when the notebook holds nothing yet: no person, no transaction, no occasion. False
 * while any count is still being read, so a full notebook never looks new for a moment.
 */
export function useNotebookEmpty(): boolean {
  const persons = useQuery(personsCountsQueryOptions);
  const transactions = useQuery(transactionsCountsQueryOptions);
  const occasions = useQuery(occasionsCountQueryOptions);
  return persons.data?.all === 0 && transactions.data?.all === 0 && occasions.data === 0;
}
