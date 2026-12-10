import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import type { ReactNode } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { handleBackendError } from '@/features/auth/routeGuard';
import { useAppearance } from '@/features/settings/useAppearance';

import '@/i18n';

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error) => handleBackendError(queryClient, error) }),
  mutationCache: new MutationCache({ onError: (error) => handleBackendError(queryClient, error) }),
});

// Keep the native splash up until the stored appearance is applied and the first view has laid
// out (010 T016): otherwise the window shows the phone's mode before the chosen one.
void SplashScreen.preventAutoHideAsync();
const hideSplash = () => SplashScreen.hide();

/** Applies the stored appearance before the first screen draws (010 research R3); the launch screen stays up meanwhile. */
function AppearanceGate({ children }: { children: ReactNode }) {
  const { isPending } = useAppearance();
  return isPending ? null : children;
}

export default function RootLayout() {
  const { i18n } = useTranslation();

  // Layout direction follows the app language (DESIGN.md §45), not the device locale.
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        {/* Status bar icons follow the theme: dark on light, light on dark. */}
        <StatusBar style="auto" />
        <AppearanceGate>
          {/* Rendered only after the gate; its first layout hides the splash. */}
          <View style={{ flex: 1, direction: i18n.dir() }} onLayout={hideSplash}>
            <Slot />
          </View>
        </AppearanceGate>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
