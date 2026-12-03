import { useRouter, type Href } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { FormGroup } from '@/design-system/FormGroup';
import { OccasionRow } from '@/design-system/OccasionRow';
import { SearchInput } from '@/design-system/SearchInput';
import { Toast } from '@/design-system/Toast';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';
import { occasionTypeIcon } from '@/features/occasions/occasionTypes';
import { filterOccasions } from '@/features/occasions/search';
import {
  occasionsMutationKeys,
  occasionTransactionCount,
  useOccasions,
} from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { SyncStatusIndicator } from '@/features/sync/SyncStatusIndicator';
import { formatCalendarDate } from '@/lib/dates';

/**
 * Occasions List (spec US2, DESIGN.md §33, Stitch `occasions_list`): root header with the add
 * action, title search (no filter action), total + sort caption, occasions (newest date first,
 * undated last) on one grouped surface, footnote. Loading / error / empty / no-results follow the
 * shared states (§43).
 */
export default function OccasionsScreen() {
  const { t, i18n } = useTranslation('occasions');
  const colors = useColors();
  const router = useRouter();
  const { occasions, loading, error, retry } = useOccasions();
  const [query, setQuery] = useState('');
  const visible = filterOccasions(occasions, query);

  // "تم حفظ المناسبة" / "تم حذف المناسبة" after returning from a save or a delete.
  const saved = useMutationToast(occasionsMutationKeys.save);
  const deleted = useMutationToast(occasionsMutationKeys.archive);

  const addOccasion = () => router.push('/occasion/new' as Href);

  // The zero label is chosen explicitly so it never depends on Intl.PluralRules in Hermes (R8).
  const countLabel = (id: string) => {
    const count = occasionTransactionCount(id);
    return count === 0 ? t('row.transactions_zero') : t('row.transactions', { count });
  };

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.loading} />;
  } else if (error) {
    body = (
      <View style={styles.error}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {t(error === 'errors.network' ? error : 'loadFailed')}
        </Text>
        <Button label={t('retry')} variant="secondary" fullWidth={false} onPress={retry} />
      </View>
    );
  } else if (occasions.length === 0) {
    body = (
      <EmptyState
        title={t('empty.title')}
        body={t('empty.body')}
        actionLabel={t('empty.action')}
        onAction={addOccasion}
      />
    );
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        title={t('noResults.title')}
        actionLabel={t('noResults.action')}
        onAction={() => setQuery('')}
      />
    );
  } else {
    body = (
      <>
        <View style={styles.sectionHeader}>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {/* `n`, not `count`: `count` would route through i18next plurals (Intl.PluralRules, R8). */}
            {t('total', { n: occasions.length })}
          </Text>
          <Text style={[styles.caption, { color: colors.textMuted }]}>{t('sortedNewest')}</Text>
        </View>

        <FormGroup>
          {visible.map((occasion) => (
            <OccasionRow
              key={occasion.id}
              title={occasion.title}
              caption={[
                t(`types.${occasion.type}`),
                occasion.date ? formatCalendarDate(occasion.date, i18n.language) : null,
              ]
                .filter(Boolean)
                .join(' • ')}
              countLabel={countLabel(occasion.id)}
              icon={occasionTypeIcon[occasion.type]}
              syncState={occasion.syncState}
              onPress={() => router.push(`/occasion/${occasion.id}` as Href)}
            />
          ))}
        </FormGroup>

        <Text style={[styles.caption, styles.footnote, { color: colors.textMuted }]}>
          {t('footnote')}
        </Text>
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="root"
        title={t('title')}
        trailing={
          <Button
            label={t('add')}
            icon={Plus}
            size="compact"
            fullWidth={false}
            onPress={addOccasion}
          />
        }
      />
      <SyncStatusIndicator />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Toast visible={saved} message={t('toast.saved')} />
        <Toast visible={deleted} message={t('toast.deleted')} />
        <SearchInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('searchPlaceholder')}
          clearAccessibilityLabel={t('searchClear')}
        />
        {body}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: spacing.space4,
    padding: spacing.space4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.space1,
  },
  caption: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  footnote: {
    textAlign: 'center',
  },
  loading: {
    paddingVertical: spacing.space8,
  },
  error: {
    alignItems: 'center',
    gap: spacing.space3,
    paddingVertical: spacing.space8,
  },
  errorText: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    textAlign: 'center',
  },
});
