import { useQuery } from '@tanstack/react-query';

import { occasionsCountQueryOptions } from '@/features/occasions/useOccasions';
import { useTourDone } from '@/features/onboarding/SectionTour';
import { personsCountsQueryOptions } from '@/features/persons/usePersons';
import { useWhatsNew } from '@/features/updates/whatsNew';

/**
 * Whether Home's add button says "add from here" (Zaki, Dec 29): no person, transaction or
 * occasion yet, and neither the Home tour nor "What's new" is on top. A count not read yet counts
 * as something there, so the label never flashes over a full notebook.
 */
export function useAddFromHere(noTransactions: boolean) {
  const { data: persons } = useQuery(personsCountsQueryOptions);
  const { data: occasions } = useQuery(occasionsCountQueryOptions);
  const { data: tourDone } = useTourDone('home');
  const { data: whatsNew, isPending: whatsNewPending } = useWhatsNew();
  return (
    noTransactions &&
    persons?.all === 0 &&
    occasions === 0 &&
    tourDone === true &&
    !whatsNewPending &&
    !whatsNew?.open
  );
}
