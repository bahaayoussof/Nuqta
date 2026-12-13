import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View, useWindowDimensions } from 'react-native';

import { Button } from '@/design-system/Button';
import { Wordmark } from '@/design-system/Wordmark';
import { spacing, useColors, useLanguageTokens } from '@/design-system/tokens';
import type { AccountStoreState } from '@/features/sync/useAccountStore';

interface SessionCheckViewProps {
  /** `false` while the session check is in flight; `true` once it could not be completed. */
  failed: boolean;
  onRetry: () => void;
  /** 004: local-store guard state after the session resolved (contracts/ui-states.md §Guard states). */
  init?: Exclude<AccountStoreState, 'ready'>;
  /** `upgrade_failed` only, and only with nothing queued (FR-032). */
  onRebuild?: () => void;
}

const INIT_COPY = {
  initializing: 'init.preparing',
  init_failed: 'init.failed',
  init_needs_connection: 'init.needsConnection',
  upgrade_failed: 'init.upgradeFailed',
} as const;

/**
 * The one view both route-group layouts show while the app-open session check has no answer:
 * auth-loading, or a localized error with a manual retry (DESIGN.md §43 "Session check"). In
 * `(app)` it also covers the local-store guard states (004): preparing, failed, needs connection,
 * upgrade failed.
 */
export function SessionCheckView({ failed, onRetry, init, onRebuild }: SessionCheckViewProps) {
  const { t } = useTranslation('auth');
  const { t: tSync } = useTranslation('sync');
  const colors = useColors();
  const { width } = useWindowDimensions();
  const { fontFamily, typography } = useLanguageTokens();
  const textStyle = [
    typography.body,
    { fontFamily, color: colors.textPrimary, textAlign: 'center' as const },
  ];

  let content;
  if (init === 'initializing') {
    content = (
      <>
        <ActivityIndicator color={colors.textPrimary} />
        <Text style={textStyle} accessibilityLiveRegion="polite">
          {tSync(INIT_COPY.initializing)}
        </Text>
      </>
    );
  } else if (init) {
    content = (
      <>
        <Text style={textStyle} accessibilityLiveRegion="polite">
          {tSync(INIT_COPY[init])}
        </Text>
        <Button label={tSync('init.retry')} onPress={onRetry} />
        {init === 'upgrade_failed' && onRebuild ? (
          <Button label={tSync('init.rebuild')} variant="secondary" onPress={onRebuild} />
        ) : null}
      </>
    );
  } else if (failed) {
    content = (
      <>
        <Text style={textStyle}>{t('session.checkFailed')}</Text>
        <Button label={t('session.retry')} onPress={onRetry} />
      </>
    );
  } else {
    content = <Wordmark width={Math.min(width * 0.52, 220)} color={colors.wordmark} />;
  }

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.space4,
        paddingHorizontal: spacing.space6,
        backgroundColor: colors.background,
      }}
    >
      {content}
    </View>
  );
}
