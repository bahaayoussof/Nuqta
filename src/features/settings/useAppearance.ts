import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { loadAppearance, saveAppearance, type AppearanceChoice } from './appearance';

export const appearanceKey = ['appearance'] as const;

export function useAppearance() {
  return useQuery({
    queryKey: appearanceKey,
    queryFn: loadAppearance,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
}

/** Writes the cache first (never rolled back), then applies and saves the choice. */
export function useSetAppearance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveAppearance,
    networkMode: 'always',
    onMutate: (choice: AppearanceChoice) => {
      queryClient.setQueryData(appearanceKey, choice);
    },
  });
}
