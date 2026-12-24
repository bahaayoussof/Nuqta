import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { DiscardSheet } from '@/components/DiscardSheet';
import { StateView } from '@/components/StateView';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { OccasionForm } from '@/features/occasions/OccasionForm';
import { useOccasion, useSaveOccasion } from '@/features/occasions/useOccasions';

/**
 * Edit Occasion (spec US4, DESIGN.md §34): the same `OccasionForm` as Add, pre-filled. An occasion
 * that is missing or archived (`not_found`, on load or on save) shows the localized message and
 * the way back to the list — never an editable form. No BottomNavigation.
 */
export default function EditOccasionScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('occasions');
  const colors = useColors();
  const router = useRouter();
  const { occasion, loading, error, retry } = useOccasion(id);
  const { save, saving, errorKey } = useSaveOccasion(id);

  const guard = useLeaveGuard(() => router.back());

  const notFound =
    error === 'errors.notFound' || errorKey === 'errors.notFound' || Boolean(occasion?.archivedAt);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (notFound || error || !occasion) {
    body = (
      <StateView
        icon={notFound ? 'calendar' : 'alert'}
        title={t(notFound ? 'errors.notFound' : 'loadFailed')}
        action={{
          label: t(notFound ? 'details.backToList' : 'retry'),
          onPress: notFound ? () => router.dismissTo('/occasions' as Href) : retry,
        }}
      />
    );
  } else {
    body = (
      <OccasionForm
        initialValues={{
          title: occasion.title,
          type: occasion.type,
          date: occasion.date ?? '',
          notes: occasion.notes ?? '',
        }}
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
