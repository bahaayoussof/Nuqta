import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { useColors } from '@/design-system/tokens';
import { PersonForm } from '@/features/persons/PersonForm';
import { useSavePerson } from '@/features/persons/usePersons';

/** Add Person (spec US1, DESIGN.md §32, Stitch `add_edit_person`). No BottomNavigation. */
export default function NewPersonScreen() {
  const { t } = useTranslation('persons');
  const colors = useColors();
  const router = useRouter();
  const { save, saving, errorKey } = useSavePerson();

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="form"
        title={t('form.addTitle')}
        trailingCaption={t('form.context')}
        onClose={() => router.back()}
        closeAccessibilityLabel={t('form.close')}
      />
      <PersonForm onSubmit={save} pending={saving} errorKey={errorKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
