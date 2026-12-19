import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Sentry from '@sentry/react-native';
import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PreferencesGate } from '@/features/settings/PreferencesGate';
import { StartupUpdateGate } from '@/features/updates/StartupUpdateGate';
import { initSentry } from '@/services/diagnostics/sentry';

import '@/i18n';

// Crash and error reporting (audit L8): error monitoring only, with PII scrubbing. The DSN is
// configured in the app (src/services/diagnostics/sentry.ts); EXPO_PUBLIC_SENTRY_DSN overrides it.
initSentry();

// One client per JS runtime. Fast Refresh re-runs this module (editing a locale file reaches it
// through '@/i18n'); a new client here left mounted screens' queries on the old one, so a save
// invalidated the new cache and the Persons list never refreshed until a restart.
const runtime = globalThis as { __nuqtaQueryClient?: QueryClient };
const queryClient: QueryClient = (runtime.__nuqtaQueryClient ??= new QueryClient());

// Keep the native splash up until the stored appearance is applied and the first view has laid
// out (010 T016): otherwise the window shows the phone's mode before the chosen one.
void SplashScreen.preventAutoHideAsync();
const hideSplash = () => SplashScreen.hide();

function RootLayout() {
  const { i18n } = useTranslation();

  // Layout direction follows the app language (DESIGN.md §45), not the device locale.
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        {/* Status bar icons follow the theme: dark on light, light on dark. */}
        <StatusBar style="auto" />
        {/* After a fresh install or "Clear data", the splash waits for the newest update. */}
        <StartupUpdateGate>
          <PreferencesGate>
            {/* Rendered only after the gate; its first layout hides the splash. */}
            <View style={{ flex: 1, direction: i18n.dir() }} onLayout={hideSplash}>
              <Slot />
            </View>
          </PreferencesGate>
        </StartupUpdateGate>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

export default Sentry.wrap(RootLayout);
