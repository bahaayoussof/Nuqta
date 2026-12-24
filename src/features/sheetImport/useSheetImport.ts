import { useMutation, useQueryClient } from '@tanstack/react-query';

import { importSheet, SheetImportError } from '@/services/sheetImport/sheetImportRepository';

import type { ExistingPeople, ImportItem } from './plan';

/** Saves the chosen import items locally, all at once; every screen's data is refreshed afterwards. */
export function useImportSheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['sheetImport', 'save'],
    mutationFn: ({ items, addTo }: { items: readonly ImportItem[]; addTo?: ExistingPeople }) =>
      importSheet(items, addTo),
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
