import { router, usePathname, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { reportError } from '@/services/diagnostics/sentry';
import { useColors } from '@/theme/tokens';

import { StateView } from './StateView';

/**
 * What an error while drawing shows, instead of the app closing (audit Dec 24, #12), and the
 * report to Sentry. It needs nothing from the providers above it: in the root layout's place
 * there are none.
 */
function ErrorView({ error, retry, onHome }: ErrorBoundaryProps & { onHome?: () => void }) {
  const { t, i18n } = useTranslation('common');
  const colors = useColors();
  useEffect(() => reportError('render', error), [error]);
  useEffect(() => SplashScreen.hide(), []);
  return (
    <View style={{ flex: 1, direction: i18n.dir(), backgroundColor: colors.background }}>
      <StateView
        icon="alert"
        title={t('crash.title')}
        body={t('crash.body')}
        action={{ label: t('crash.retry'), onPress: () => void retry() }}
        secondaryAction={onHome ? { label: t('crash.home'), onPress: onHome } : undefined}
      />
    </View>
  );
}

/** In a screen's place: the navigation around it still works, so it offers the way to Home. */
export function ScreenError(props: ErrorBoundaryProps) {
  const pathname = usePathname();
  return (
    <ErrorView {...props} onHome={pathname === '/' ? undefined : () => router.dismissTo('/')} />
  );
}

/** In a layout's place: the navigation is gone with it, so trying again is the only way on. */
export function LayoutError(props: ErrorBoundaryProps) {
  return <ErrorView {...props} />;
}
