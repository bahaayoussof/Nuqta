import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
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

  const notFound =
    error === 'errors.notFound' || errorKey === 'errors.notFound' || Boolean(occasion?.archivedAt);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (notFound || error || !occasion) {
    body = (
      <View style={[styles.state, styles.error]}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {t(notFound ? 'errors.notFound' : error === 'errors.network' ? error : 'loadFailed')}
        </Text>
        <Button
          label={t(notFound ? 'details.backToList' : 'retry')}
          variant="secondary"
          fullWidth={false}
          onPress={notFound ? () => router.dismissTo('/occasions' as Href) : retry}
        />
      </View>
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
