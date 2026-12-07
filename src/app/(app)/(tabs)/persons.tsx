import { useRouter, type Href } from 'expo-router';
import { Check, SlidersHorizontal, UserPlus, Users } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { FilterChips } from '@/design-system/FilterChips';
import { PersonRow } from '@/design-system/PersonRow';
import { SearchInput } from '@/design-system/SearchInput';
import { SegmentedControl, type SegmentOption } from '@/design-system/SegmentedControl';
import { Toast } from '@/design-system/Toast';
import {
  fontFamily,
  hairlineWidth,
  radius,
  spacing,
  typography,
  useColors,
} from '@/design-system/tokens';
import {
  countByStatus,
  filterPersons,
  statusDot,
  type BalanceFilter,
} from '@/features/persons/search';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { personsMutationKeys, usePersons } from '@/features/persons/usePersons';
import { SyncStatusIndicator } from '@/features/sync/SyncStatusIndicator';

const FILTERS: BalanceFilter[] = ['all', 'positive', 'negative', 'settled'];

/**
 * Persons List (spec US1/US2, DESIGN.md §27, Stitch `persons_list_canonical`): root header with
 * the add action, name/relationship search with the filter action, balance chips with counts,
 * section header, persons (relationship caption) on one grouped surface, balance footnote. The
 * filter action opens the Persons filter sheet (`filter_bottom_sheet_canonical` layout, balance
 * status only); chips and sheet share one filter. Loading / error / empty / no-results follow
 * the shared states (§43).
 */
export default function PersonsScreen() {
  const { t } = useTranslation('persons');
  const colors = useColors();
  const router = useRouter();
  const { persons, loading, error, retry } = usePersons();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<BalanceFilter>('all');
  // Unapplied choice inside the sheet; `null` = sheet closed.
  const [draft, setDraft] = useState<BalanceFilter | null>(null);
  const visible = filterPersons(persons, query, filter);
  const counts = countByStatus(persons);

  const filterLabel = (value: BalanceFilter) =>
    value === 'all' ? t('filter.all') : t(`common:balance.row.${value}`);
  const chips = FILTERS.map((value) => ({
    value,
    label: t('filter.chip', { label: filterLabel(value), n: counts[value] }),
  }));
  const segments: SegmentOption<BalanceFilter>[] = FILTERS.map((value) => ({
    value,
    label: filterLabel(value),
    dot: statusDot(value),
  }));
  const clearAll = () => {
    setQuery('');
    setFilter('all');
  };

  // "تم حفظ الشخص" / "تم حذف الشخص" after returning from a save or a delete.
  const saved = useMutationToast(personsMutationKeys.save);
  const deleted = useMutationToast(personsMutationKeys.archive);

  const addPerson = () => router.push('/person/new' as Href);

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
  } else if (persons.length === 0) {
    body = (
      <EmptyState
        title={t('empty.title')}
        body={t('empty.body')}
        actionLabel={t('empty.action')}
        onAction={addPerson}
      />
    );
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        title={t('noResults.title')}
        actionLabel={t('noResults.action')}
        onAction={clearAll}
      />
    );
  } else {
    body = (
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          {t('sectionTitle')}
        </Text>
        <Text style={[styles.caption, { color: colors.textMuted }]}>
          {t('sortedAlphabetically')}
        </Text>
      </View>
    );
  }
  // Virtualized: re-rendering ~430 rows on every save missed SC-002 with real balances (005 D5).
  const rows = !loading && !error && visible.length > 0 ? visible : [];
  const lastIndex = rows.length - 1;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="root"
        title={t('title')}
        subtitle={t('subtitle')}
        leadingIcon={Users}
        trailing={
          <Button
            label={t('add')}
            icon={UserPlus}
            size="compact"
            fullWidth={false}
            onPress={addPerson}
          />
        }
      />
      <SyncStatusIndicator />
      <FlatList
        data={rows}
        keyExtractor={(person) => person.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={styles.header}>
            <Toast visible={saved} message={t('toast.saved')} />
            <Toast visible={deleted} message={t('toast.deleted')} />
            <SearchInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('searchPlaceholder')}
              clearAccessibilityLabel={t('searchClear')}
              onFilterPress={() => setDraft(filter)}
              filterAccessibilityLabel={t('filter.open')}
            />
            {!loading && !error && persons.length > 0 ? (
              <FilterChips options={chips} selected={filter} onSelect={setFilter} />
            ) : null}
            {body}
          </View>
        }
        ItemSeparatorComponent={() => (
          <View style={{ height: hairlineWidth, backgroundColor: colors.divider }} />
        )}
        renderItem={({ item: person, index }) => (
          <View
            style={[
              { backgroundColor: colors.surface },
              index === 0 && styles.groupFirst,
              index === lastIndex && styles.groupLast,
            ]}
          >
            <PersonRow
              name={person.name}
              caption={person.relationship}
              balanceMinor={person.balanceMinor}
              status={person.status}
              syncState={person.syncState}
              onPress={() => router.push(`/person/${person.id}` as Href)}
            />
          </View>
        )}
        ListFooterComponent={
          rows.length > 0 ? (
            <Text style={[styles.caption, styles.footnote, { color: colors.textMuted }]}>
              {t('balanceFootnote')}
            </Text>
          ) : null
        }
      />

      <BottomSheet
        visible={draft !== null}
        title={t('filter.title')}
        icon={SlidersHorizontal}
        closeAccessibilityLabel={t('filter.close')}
        onClose={() => setDraft(null)}
      >
        <View style={styles.sheetSection}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('filter.balanceStatus')}
          </Text>
          <SegmentedControl
            options={segments}
            selected={draft ?? filter}
            onSelect={setDraft}
            accessibilityLabel={t('filter.balanceStatus')}
          />
        </View>
        <View style={styles.sheetActions}>
          <View style={styles.sheetApply}>
            <Button
              label={t('filter.apply')}
              icon={Check}
              onPress={() => {
                setFilter(draft ?? filter);
                setDraft(null);
              }}
            />
          </View>
          <Button
            label={t('filter.clear')}
            variant="neutral"
            fullWidth={false}
            onPress={() => setDraft('all')}
          />
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: spacing.space4,
  },
  header: {
    gap: spacing.space4,
    paddingBottom: spacing.space4,
  },
  groupFirst: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  groupLast: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  caption: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  footnote: {
    textAlign: 'center',
    paddingTop: spacing.space4,
  },
  sheetSection: {
    gap: spacing.space2,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: spacing.space3,
  },
  sheetApply: {
    flex: 1,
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
