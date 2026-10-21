import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';

/**
 * Routing shell only — `(app)` needs a matchable index for the route guard's redirect target
 * (T022) before any signed-in screen exists. Replaced once a real signed-in home/tabs group is
 * built (per plan.md's `(tabs)` structure, not part of this feature). Until then it carries the
 * one way into Account/Profile.
 */
export default function AppIndex() {
  const colors = useColors();
  const router = useRouter();
  const { t } = useTranslation('auth');
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.space4,
        padding: spacing.space6,
        backgroundColor: colors.background,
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
  );
}
