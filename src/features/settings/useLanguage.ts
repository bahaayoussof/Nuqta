import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { loadLanguage, saveLanguage, type AppLanguage } from './language';

export const languageKey = ['language'] as const;

export function useLanguage() {
  return useQuery({
    queryKey: languageKey,
    queryFn: loadLanguage,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
}

/**
 * Saves then applies the language. One scope: saves run one after another, so quick taps can't
 * land out of order. The control shows the applied language (`i18n.language`), not this cache.
 */
export function useSetLanguage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveLanguage,
    scope: { id: 'language' },
    networkMode: 'always',
    onMutate: (language: AppLanguage) => {
      queryClient.setQueryData(languageKey, language);
    },
  });
}
