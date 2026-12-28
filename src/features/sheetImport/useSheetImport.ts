import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  importSheet,
  listImportOccasions,
  listRecorded,
  SheetImportError,
} from '@/services/sheetImport/sheetImportRepository';

import { LOCAL_READ } from '@/features/transactions/queries';

import type { OccasionWrites } from './occasions';
import type { ExistingPeople, ImportItem } from './plan';
import type { PeopleDetails, PersonDetails } from './workbookTables';

/** Read once each time the import opens, and again after an import. */
export const recordedQueryOptions = queryOptions({
  queryKey: ['sheetImport', 'recorded'],
  queryFn: listRecorded,
  ...LOCAL_READ,
  gcTime: 0,
});

export const importOccasionsQueryOptions = queryOptions({
  queryKey: ['sheetImport', 'occasions'],
  queryFn: listImportOccasions,
  ...LOCAL_READ,
  gcTime: 0,
});

/** Saves the chosen import items locally, all at once; every screen's data is refreshed afterwards. */
export function useImportSheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['sheetImport', 'save'],
    mutationFn: ({
      items,
      addTo,
      details,
      alone,
      occasions,
    }: {
      items: readonly ImportItem[];
      addTo?: ExistingPeople;
      details?: PeopleDetails;
      alone?: readonly PersonDetails[];
      occasions?: OccasionWrites;
    }) => importSheet(items, addTo, details, alone, occasions),
    // Local writes never wait for the network (cerebrum: local mutations need 'always').
    networkMode: 'always',
    onSuccess: () => {
      // Not returned: the result shows without waiting for every list to read again.
      void queryClient.invalidateQueries();
    },
  });
}

/** The `settings` copy for a failed import. */
export function sheetImportErrorKey(error: unknown): string {
  return error instanceof SheetImportError && error.category === 'storage_full'
    ? 'settings:sheetImport.storageFull'
    : 'settings:sheetImport.failed';
}
