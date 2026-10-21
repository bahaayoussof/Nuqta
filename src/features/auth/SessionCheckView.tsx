import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';

interface SessionCheckViewProps {
  /** `false` while the session check is in flight; `true` once it could not be completed. */
  failed: boolean;
  onRetry: () => void;
}

/**
 * The one view both route-group layouts show while the app-open session check has no answer:
 * auth-loading, or a localized error with a manual retry (DESIGN.md §43 "Session check").
 */
export function SessionCheckView({ failed, onRetry }: SessionCheckViewProps) {
  const { t } = useTranslation('auth');
  const colors = useColors();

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
      {failed ? (
        <>
          <Text
            style={[
              typography.body,
              { fontFamily, color: colors.textPrimary, textAlign: 'center' },
            ]}
          >
            {t('session.checkFailed')}
          </Text>
          <Button label={t('session.retry')} onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator color={colors.textPrimary} />
      )}
    </View>
  );
}
