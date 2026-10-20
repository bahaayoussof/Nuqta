import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { handleBackendError } from '@/features/auth/routeGuard';

import '@/i18n';

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error) => handleBackendError(queryClient, error) }),
  mutationCache: new MutationCache({ onError: (error) => handleBackendError(queryClient, error) }),
});

export default function RootLayout() {
  const { i18n } = useTranslation();

  // Layout direction follows the app language (DESIGN.md §45), not the device locale.
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <View style={{ flex: 1, direction: i18n.dir() }}>
          <Slot />
        </View>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
