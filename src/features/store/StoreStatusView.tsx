import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { spacing, useColors, useLanguageTokens } from '@/design-system/tokens';

import type { StoreGateState } from './useStoreGate';

const BODY: Record<Exclude<StoreGateState, 'ready'>, string> = {
  opening: 'backup:store.opening',
  failed: 'backup:store.failed',
  upgrade_failed: 'backup:store.upgradeFailed',
  storage_full: 'backup:store.storageFull',
  update_required: 'backup:store.updateRequiredBody',
  unreadable: 'backup:store.unreadableBody',
  legacy_import_failed: 'backup:store.legacyImportFailed',
};

/** While the store opens, or when it could not be opened (nothing on the device is changed). */
export function StoreStatusView({
  state,
  onRetry,
}: {
  state: Exclude<StoreGateState, 'ready'>;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const { fontFamily, typography } = useLanguageTokens();
  const textStyle = [
    typography.body,
    { fontFamily, color: colors.textPrimary, textAlign: 'center' as const },
  ];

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
      {state === 'opening' ? <ActivityIndicator color={colors.textPrimary} /> : null}
      {state === 'update_required' ? (
        <Text
          style={[typography.title, { fontFamily, color: colors.textPrimary, textAlign: 'center' }]}
          accessibilityRole="header"
        >
          {t('backup:store.updateRequiredTitle')}
        </Text>
      ) : null}
      <Text style={textStyle} accessibilityLiveRegion="polite">
        {t(BODY[state])}
      </Text>
      {state !== 'opening' && state !== 'update_required' ? (
        <Button label={t('backup:store.retry')} onPress={onRetry} />
      ) : null}
    </View>
  );
}
