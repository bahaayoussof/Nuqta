import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { DiscardSheet } from '@/components/DiscardSheet';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useColors } from '@/theme/tokens';
import { OccasionForm } from '@/features/occasions/OccasionForm';
import { useSaveOccasion } from '@/features/occasions/useOccasions';

/** Add Occasion (spec US1, DESIGN.md §34, Stitch `add_edit_occasion_unified_inputs`). No BottomNavigation. */
export default function NewOccasionScreen() {
  const { t } = useTranslation('occasions');
  const colors = useColors();
  const router = useRouter();
  const { save, saving, errorKey } = useSaveOccasion();

  const guard = useLeaveGuard(() => router.back());

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="form"
        title={t('form.addTitle')}
        trailingCaption={t('form.context')}
        onClose={guard.close}
        closeAccessibilityLabel={t('form.close')}
      />
      <OccasionForm
        onSubmit={save}
        pending={saving}
        errorKey={errorKey}
        onDirtyChange={guard.onDirtyChange}
      />
      <DiscardSheet {...guard.sheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
