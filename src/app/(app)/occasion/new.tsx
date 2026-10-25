import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { useColors } from '@/design-system/tokens';
import { OccasionForm } from '@/features/occasions/OccasionForm';
import { useSaveOccasion } from '@/features/occasions/useOccasions';

/** Add Occasion (spec US1, DESIGN.md §34, Stitch `add_edit_occasion_unified_inputs`). No BottomNavigation. */
export default function NewOccasionScreen() {
  const { t } = useTranslation('occasions');
  const colors = useColors();
  const router = useRouter();
  const { save, saving, errorKey } = useSaveOccasion();

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="form"
        title={t('form.addTitle')}
        trailingCaption={t('form.context')}
        onClose={() => router.back()}
        closeAccessibilityLabel={t('form.close')}
      />
      <OccasionForm onSubmit={save} pending={saving} errorKey={errorKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
