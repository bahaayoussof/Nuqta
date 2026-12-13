import { useMutation, useQueryClient } from '@tanstack/react-query';

import { importSheet, SheetImportError } from '@/services/import/sheetImportRepository';

import type { ImportPlan } from './plan';

/** Saves an import plan locally; every screen's data is refreshed afterwards. */
export function useImportSheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['sheetImport', 'save'],
    mutationFn: ({ plan, date }: { plan: ImportPlan; date: string }) => importSheet(plan, date),
    // Local writes never wait for the network (cerebrum: local mutations need 'always').
    networkMode: 'always',
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** The `settings` copy for a failed import. */
export function sheetImportErrorKey(error: unknown): string {
  return error instanceof SheetImportError && error.category === 'storage_full'
    ? 'settings:sheetImport.storageFull'
    : 'settings:sheetImport.failed';
}
