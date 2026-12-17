import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { AppFlatList } from '@/design-system/AppFlatList';
import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { Fab, FAB_CLEARANCE } from '@/design-system/Fab';
import { FilterChips } from '@/design-system/FilterChips';
import { PersonRow } from '@/design-system/PersonRow';
import { SearchInput } from '@/design-system/SearchInput';
import { hideToasts, Toast, ToastOverlay } from '@/design-system/Toast';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import {
  countByStatus,
  filterPersons,
  personSearchIndex,
  type BalanceFilter,
} from '@/features/persons/search';
import { useMutationToast } from '@/features/persons/useMutationToast';
import {
  personsMutationKeys,
  usePersons,
  type PersonListItem,
} from '@/features/persons/usePersons';

const FILTERS: BalanceFilter[] = ['all', 'positive', 'negative', 'settled'];

function isBalanceFilter(value: string | undefined): value is BalanceFilter {
  return value === 'all' || value === 'positive' || value === 'negative' || value === 'settled';
}

/**
 * One list row. Memoized with a stable `onOpen`, so a keystroke, chip tap or toast no longer
 * re-renders every mounted row; a row still updates on its own when the language or color scheme
 * changes (its hooks subscribe).
 */
const PersonListRow = memo(function PersonListRow({
  person,
  onOpen,
}: {
  person: PersonListItem;
  onOpen: (id: string) => void;
}) {
  return (
    <PersonRow
      name={person.name}
      caption={person.relationship}
      balanceMinor={person.balanceMinor}
      status={person.status}
      onPress={() => onOpen(person.id)}
    />
  );
});

/**
 * Persons List (spec US1/US2, DESIGN.md §27, Stitch `persons_list_canonical`): title-only root
 * header, the add-person FAB (owner, 2026-12-10), name/relationship search, balance chips with
 * counts, persons (relationship caption) on one grouped surface, balance footnote, and a floating
 * toast under the header. Loading / error / empty / no-results follow the shared states (§43).
 */
export default function PersonsScreen() {
  const styles = useStyles();
  const { t } = useTranslation('persons');
  const colors = useColors();
  const router = useRouter();
  // `at` changes on every tap from the Home hero, so the same filter applies again after a chip change.
  const { filter: filterParam, at: filterAt } = useLocalSearchParams<{
    filter?: string;
    at?: string;
  }>();
  const filterRequest = `${filterParam ?? ''}:${filterAt ?? ''}`;
  const { persons, loading, error, retry } = usePersons();
  const [query, setQuery] = useState('');
  const [prevFilterRequest, setPrevFilterRequest] = useState(filterRequest);
  const [filter, setFilter] = useState<BalanceFilter>(() =>
    isBalanceFilter(filterParam) ? filterParam : 'all',
  );
  if (filterRequest !== prevFilterRequest) {
    setPrevFilterRequest(filterRequest);
    if (isBalanceFilter(filterParam)) {
      setFilter(filterParam);
    }
  }
  const index = useMemo(() => personSearchIndex(persons), [persons]);
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const deferredQuery = useDeferredValue(query);
  const visible = useMemo(
    () => filterPersons(persons, deferredQuery, filter, index),
    [persons, deferredQuery, filter, index],
  );
  const counts = useMemo(() => countByStatus(persons), [persons]);

  const filterLabel = (value: BalanceFilter) =>
    value === 'all' ? t('filter.all') : t(`common:balance.row.${value}`);
  const chips = FILTERS.map((value) => ({
    value,
    label: t('filter.chip', { label: filterLabel(value), n: counts[value] }),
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
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>{t('loadFailed')}</Text>
        <Button label={t('retry')} variant="secondary" fullWidth={false} onPress={retry} />
      </View>
    );
  } else if (persons.length === 0) {
    body = <EmptyState icon="users" title={t('empty.title')} body={t('empty.body')} />;
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        icon="search"
        title={t('noResults.title')}
        actionLabel={t('noResults.action')}
        onAction={clearAll}
      />
    );
  } else {
    body = null;
  }
  // Virtualized: re-rendering ~430 rows on every save missed SC-002 with real balances (005 D5).
  const rows = !loading && !error && visible.length > 0 ? visible : [];
  const openPerson = useCallback((id: string) => router.push(`/person/${id}` as Href), [router]);
  const renderItem = useCallback(
    ({ item }: { item: PersonListItem }) => <PersonListRow person={item} onOpen={openPerson} />,
    [openPerson],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('title')} />
      <View style={styles.body}>
        <AppFlatList
          data={rows}
          keyExtractor={(person) => person.id}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={hideToasts}
          initialNumToRender={12}
          windowSize={7}
          ListHeaderComponent={
            <View style={styles.header}>
              <SearchInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('searchPlaceholder')}
                clearAccessibilityLabel={t('searchClear')}
              />
              {!loading && !error && persons.length > 0 ? (
                <FilterChips options={chips} selected={filter} onSelect={setFilter} />
              ) : null}
              {rows.length > 0 ? (
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {t('balanceFootnote')}
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={body}
          renderItem={renderItem}
        />
        <ToastOverlay>
          <Toast visible={saved} message={t('toast.saved')} />
          <Toast visible={deleted} message={t('toast.deleted')} />
        </ToastOverlay>
        <Fab accessibilityLabel={t('common:add.person')} onPress={addPerson} />
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  content: {
    padding: spacing.space4,
    paddingBottom: FAB_CLEARANCE,
  },
  header: {
    gap: spacing.space4,
    paddingBottom: spacing.space4,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
