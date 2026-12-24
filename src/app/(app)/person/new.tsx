import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { DiscardSheet } from '@/components/DiscardSheet';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useColors } from '@/theme/tokens';
import { PersonForm } from '@/features/persons/PersonForm';
import { personsListQueryOptions, useSavePerson } from '@/features/persons/usePersons';

/** Add Person (spec US1, DESIGN.md §32, Stitch `add_edit_person`). No BottomNavigation. */
export default function NewPersonScreen() {
  const { t } = useTranslation('persons');
  const colors = useColors();
  const router = useRouter();
  const { save, saving, errorKey } = useSavePerson();

  const { data: people } = useQuery(personsListQueryOptions);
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
      <PersonForm
        people={people}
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
