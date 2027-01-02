import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Sentry from '@sentry/react-native';
import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LayoutError, ScreenError } from '@/components/ErrorScreen';
import { slowMutationCache } from '@/dev/slowMutations';
import { PreferencesGate } from '@/features/settings/PreferencesGate';
import { hideSplashLater } from '@/features/startup/splash';
import { initSentry } from '@/services/diagnostics/sentry';

import '@/i18n';

// Crash and error reporting (audit L8): error monitoring only, with PII scrubbing. The DSN is
// configured in the app (src/services/diagnostics/sentry.ts); EXPO_PUBLIC_SENTRY_DSN overrides it.
const reporting = initSentry();

// One client per JS runtime. Fast Refresh re-runs this module (editing a locale file reaches it
// through '@/i18n'); a new client here left mounted screens' queries on the old one, so a save
// invalidated the new cache and the Persons list never refreshed until a restart.
const runtime = globalThis as { __nuqtaQueryClient?: QueryClient };
const queryClient: QueryClient = (runtime.__nuqtaQueryClient ??= new QueryClient({
  mutationCache: slowMutationCache(),
}));

// Keep the native splash up until the stored appearance is applied (010 T016: otherwise the window
// shows the phone's mode before the chosen one) and the first screen is ready (`features/startup/
// splash`).
void SplashScreen.preventAutoHideAsync();

// An error while drawing one screen shows a message in that screen's place; the rest of the app goes
// on. An error in a layout itself is caught by the layout's own `ErrorBoundary`.
export const unstable_settings = { screenErrorBoundary: ScreenError };
export { LayoutError as ErrorBoundary };

function RootLayout() {
  const { i18n } = useTranslation();

  // Layout direction follows the app language (DESIGN.md §45), not the device locale.
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        {/* Status bar icons follow the theme: dark on light, light on dark. */}
        <StatusBar style="auto" />
        <PreferencesGate>
          {/* Rendered only after the gate. */}
          <View style={{ flex: 1, direction: i18n.dir() }} onLayout={hideSplashLater}>
            <Slot />
          </View>
        </PreferencesGate>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

// Where Sentry isn't started (debug builds, Nuqta Dev) its wrapper would only warn about that.
export default reporting ? Sentry.wrap(RootLayout) : RootLayout;
