import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { handleBackendError } from '@/features/auth/routeGuard';
import { PreferencesGate } from '@/features/settings/PreferencesGate';

import '@/i18n';

// One client per JS runtime. Fast Refresh re-runs this module (editing a locale file reaches it
// through '@/i18n'); a new client here left mounted screens' queries on the old one, so a save
// invalidated the new cache and the Persons list never refreshed until a restart.
const runtime = globalThis as { __nuqtaQueryClient?: QueryClient };
const queryClient: QueryClient = (runtime.__nuqtaQueryClient ??= new QueryClient({
  queryCache: new QueryCache({ onError: (error) => handleBackendError(queryClient, error) }),
  mutationCache: new MutationCache({ onError: (error) => handleBackendError(queryClient, error) }),
}));

// Keep the native splash up until the stored appearance is applied and the first view has laid
// out (010 T016): otherwise the window shows the phone's mode before the chosen one.
void SplashScreen.preventAutoHideAsync();
const hideSplash = () => SplashScreen.hide();

export default function RootLayout() {
  const { i18n } = useTranslation();

  // Layout direction follows the app language (DESIGN.md §45), not the device locale.
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        {/* Status bar icons follow the theme: dark on light, light on dark. */}
        <StatusBar style="auto" />
        <PreferencesGate>
          {/* Rendered only after the gate; its first layout hides the splash. */}
          <View style={{ flex: 1, direction: i18n.dir() }} onLayout={hideSplash}>
            <Slot />
          </View>
        </PreferencesGate>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
