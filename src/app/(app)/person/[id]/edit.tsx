import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { PersonForm } from '@/features/persons/PersonForm';
import { usePerson, useSavePerson } from '@/features/persons/usePersons';

/**
 * Edit Person (spec US4, DESIGN.md §32): the same `PersonForm` as Add, pre-filled. A person that
 * is missing or archived meanwhile (`not_found`, on load or on save) shows the localized message
 * and the way back to the list. No BottomNavigation.
 */
export default function EditPersonScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('persons');
  const colors = useColors();
  const router = useRouter();
  const { person, loading, error, retry } = usePerson(id);
  const { save, saving, errorKey } = useSavePerson(id);

  const notFound =
    error === 'errors.notFound' || errorKey === 'errors.notFound' || Boolean(person?.archivedAt);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (notFound || error || !person) {
    body = (
      <View style={[styles.state, styles.error]}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {t(notFound ? 'errors.notFound' : error === 'errors.network' ? error : 'loadFailed')}
        </Text>
        <Button
          label={t(notFound ? 'details.backToList' : 'retry')}
          variant="secondary"
          fullWidth={false}
          onPress={notFound ? () => router.dismissTo('/persons' as Href) : retry}
        />
      </View>
    );
  } else {
    body = (
      <PersonForm
        initialValues={{
          name: person.name,
          phone: person.phone ?? '',
          relationship: person.relationship ?? '',
          notes: person.notes ?? '',
        }}
        onSubmit={save}
        pending={saving}
        errorKey={errorKey}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="form"
        title={t('form.editTitle')}
        trailingCaption={t('form.context')}
        onClose={() => router.back()}
        closeAccessibilityLabel={t('form.close')}
      />
      {body}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  state: {
    paddingVertical: spacing.space8,
    paddingHorizontal: spacing.space4,
  },
  error: {
    alignItems: 'center',
    gap: spacing.space3,
  },
  errorText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
