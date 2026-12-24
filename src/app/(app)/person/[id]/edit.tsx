import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { DiscardSheet } from '@/components/DiscardSheet';
import { StateView } from '@/components/StateView';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { PersonForm } from '@/features/persons/PersonForm';
import { personFormValues } from '@/features/persons/schemas';
import { personsListQueryOptions, usePerson, useSavePerson } from '@/features/persons/usePersons';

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

  const { data: people } = useQuery(personsListQueryOptions);
  const guard = useLeaveGuard(() => router.back());

  const notFound =
    error === 'errors.notFound' || errorKey === 'errors.notFound' || Boolean(person?.archivedAt);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (notFound || error || !person) {
    body = (
      <StateView
        icon={notFound ? 'users' : 'alert'}
        title={t(notFound ? 'errors.notFound' : 'loadFailed')}
        action={{
          label: t(notFound ? 'details.backToList' : 'retry'),
          onPress: notFound ? () => router.dismissTo('/persons' as Href) : retry,
        }}
      />
    );
  } else {
    body = (
      <PersonForm
        initialValues={personFormValues(person)}
        people={people}
        selfId={id}
        onSubmit={save}
        pending={saving}
        errorKey={errorKey}
        onDirtyChange={guard.onDirtyChange}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="form"
        title={t('form.editTitle')}
        trailingCaption={t('form.context')}
        onClose={guard.close}
        closeAccessibilityLabel={t('form.close')}
      />
      {body}
      <DiscardSheet {...guard.sheet} />
    </View>
  );
}

const useStyles = createStyles(() => ({
  screen: {
    flex: 1,
  },
  state: {
    paddingVertical: spacing.space8,
    paddingHorizontal: spacing.space4,
  },
}));
