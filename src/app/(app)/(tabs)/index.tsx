import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';
import { SyncStatusIndicator } from '@/features/sync/SyncStatusIndicator';

/**
 * Routing shell only — `(app)` needs a matchable index for the route guard's redirect target
 * (T022) before any signed-in screen exists. Replaced once a real signed-in home/tabs group is
 * built (per plan.md's `(tabs)` structure, not part of this feature). Until then it carries the
 * one way into Account/Profile. 004: the sync indicator sits at the top (no header here).
 */
export default function AppIndex() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('auth');
  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.background }}>
      <SyncStatusIndicator />
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.space4,
          padding: spacing.space6,
        }}
      >
        <Text style={[typography.body, { fontFamily, color: colors.textPrimary }]}>nuqta</Text>
        <Button
          label={t('account.title')}
          variant="secondary"
          // The generated route types list `account/index.tsx` only as `/account/index`.
          onPress={() => router.push('/(app)/account' as Href)}
        />
      </View>
    </View>
  );
}
