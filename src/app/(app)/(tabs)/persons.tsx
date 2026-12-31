import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { memo, useCallback, useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Keyboard, View } from 'react-native';

import { AppFlatList } from '@/components/AppFlatList';
import { AppHeader } from '@/components/AppHeader';
import { Fab, useFabClearance } from '@/components/Fab';
import { FilterPill, FilterSheet } from '@/components/FilterSheet';
import { useOpenScreen } from '@/features/navigation/useOpenScreen';
import { PersonRow, PersonRowSkeleton } from '@/features/persons/PersonRow';
import { AddOrImportSheet } from '@/features/sheetImport/AddOrImportSheet';
import { SearchInput } from '@/components/SearchInput';
import { SkeletonGroup } from '@/components/Skeleton';
import { StateView } from '@/components/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { useSkeleton } from '@/hooks/useSkeleton';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import type { BalanceFilter } from '@/features/persons/search';
import { transactionsCountsQueryOptions } from '@/features/transactions/queries';
import { useAddHint } from '@/features/onboarding/useAddHint';
import { useMutationToast } from '@/hooks/useMutationToast';
import {
  personsMutationKeys,
  usePersonsPage,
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
 * header, the add-person FAB (owner, 2026-12-10), name/relationship search, balance filter in a
 * sheet, persons (relationship caption) on one grouped surface, and a floating
 * toast under the header. Loading / error / empty / no-results follow the shared states (§43).
 */
export default function PersonsScreen() {
  const styles = useStyles();
  const fabClearance = useFabClearance();
  const { t } = useTranslation('persons');
  const colors = useColors();
  const router = useRouter();
  const open = useOpenScreen();
  // `at` changes on every tap from the Home hero, so the same filter applies again after a chip change.
  const { filter: filterParam, at: filterAt } = useLocalSearchParams<{
    filter?: string;
    at?: string;
  }>();
  const filterRequest = `${filterParam ?? ''}:${filterAt ?? ''}`;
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
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const deferredQuery = useDeferredValue(query);
  // SQL-paged persons for this search + filter: the screen holds the loaded pages only.
  const {
    persons,
    counts,
    total,
    loading: reading,
    error,
    retry,
    fetchNextPage,
    hasMore,
    isFetchingNextPage,
  } = usePersonsPage({ query: deferredQuery, filter });
  const loading = useSkeleton(reading);

  const filterLabel = (value: BalanceFilter) =>
    value === 'all' ? t('filter.all') : t(`common:balance.row.${value}`);
  const filterOptions = FILTERS.map((value) => ({
    value,
    label: filterLabel(value),
    count: counts[value],
  }));
  const [filtering, setFiltering] = useState(false);
  // Before the first transaction everyone is "settled": nothing to filter (Zaki, Dec 30).
  const { data: transactionCounts } = useQuery(transactionsCountsQueryOptions);
  const canFilter = !loading && !error && counts.all > 0 && (transactionCounts?.all ?? 0) > 0;
  const openFilter = () => {
    Keyboard.dismiss();
    setFiltering(true);
  };
  const clearAll = () => {
    setQuery('');
    setFilter('all');
  };

  // "تم حذف الشخص" after returning from a delete. A save says nothing: the list shows it (Zaki, Dec 28).
  const deleted = useMutationToast(personsMutationKeys.archive);

  const openAddPerson = () => router.push('/person/new' as Href);
  // With nothing listed yet, the FAB offers the import too.
  const [adding, setAdding] = useState(false);
  const empty = !loading && !error && counts.all === 0;
  const { hint, dismiss } = useAddHint('persons', empty);
  const addPerson = () => {
    dismiss();
    if (empty) setAdding(true);
    else openAddPerson();
  };

  let body;
  if (loading) {
    body = (
      <SkeletonGroup>
        {[0, 1, 2, 3, 4, 5, 6].map((index) => (
          <PersonRowSkeleton key={index} index={index} />
        ))}
      </SkeletonGroup>
    );
  } else if (error) {
    body = (
      <StateView
        icon="alert"
        title={t('listError.title')}
        body={t('listError.body')}
        action={{ label: t('retry'), onPress: retry }}
      />
    );
  } else if (counts.all === 0) {
    // No buttons here: the FAB adds, or imports from a sheet (Zaki, Dec 26).
    body = <StateView icon="users" title={t('empty.title')} body={t('empty.body')} />;
  } else if (total === 0) {
    body = (
      <StateView
        icon="search"
        title={t('noResults.title')}
        action={{ label: t('noResults.action'), onPress: clearAll }}
      />
    );
  } else {
    body = null;
  }
  // Virtualized: re-rendering ~430 rows on every save missed SC-002 with real balances (005 D5).
  const rows = !loading && !error && persons.length > 0 ? persons : [];
  const openPerson = useCallback((id: string) => open(`/person/${id}`), [open]);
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
          contentContainerStyle={[
            styles.content,
            { paddingBottom: fabClearance },
            !loading && rows.length === 0 && styles.centered,
          ]}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={hideToasts}
          initialNumToRender={12}
          windowSize={7}
          onEndReached={() => {
            if (hasMore && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator color={colors.primary} style={styles.loading} />
            ) : undefined
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <SearchInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('searchPlaceholder')}
                clearAccessibilityLabel={t('searchClear')}
                onFilterPress={canFilter ? openFilter : undefined}
                filterAccessibilityLabel={t('common:filter.title')}
                filterActive={filter !== 'all'}
              />
              {filter !== 'all' ? (
                <FilterPill label={filterLabel(filter)} onClear={() => setFilter('all')} />
              ) : null}
            </View>
          }
          ListEmptyComponent={body ?? undefined}
          renderItem={renderItem}
        />
        <ToastOverlay>
          <Toast visible={deleted} message={t('toast.deleted')} />
        </ToastOverlay>
        <Fab accessibilityLabel={t('common:add.person')} onPress={addPerson} halo={hint} />
      </View>
      {canFilter ? (
        <FilterSheet
          visible={filtering}
          options={filterOptions}
          selected={filter}
          onSelect={setFilter}
          onClose={() => setFiltering(false)}
        />
      ) : null}
      <AddOrImportSheet
        visible={adding}
        onClose={() => setAdding(false)}
        icon="userPlus"
        label={t('common:add.person')}
        onAdd={openAddPerson}
      />
    </View>
  );
}

const useStyles = createStyles(() => ({
  screen: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  // A state (error, empty, no results) fills the space under the search and sits in its middle.
  centered: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  content: {
    padding: spacing.space4,
  },
  header: {
    gap: spacing.space4,
    paddingBottom: spacing.space4,
  },
  loading: {
    paddingVertical: spacing.space8,
  },
}));
