import { useRouter, type Href } from 'expo-router';
import { memo, useCallback, useDeferredValue, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Keyboard, View } from 'react-native';

import { AppFlatList } from '@/components/AppFlatList';
import { AppHeader } from '@/components/AppHeader';
import { Fab, useFabClearance } from '@/components/Fab';
import { FilterPill, FilterSheet } from '@/components/FilterSheet';
import { SearchInput } from '@/components/SearchInput';
import { StateView } from '@/components/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { SkeletonGroup } from '@/components/Skeleton';
import { TransactionRow, TransactionRowSkeleton } from '@/components/TransactionRow';
import { useSkeleton } from '@/hooks/useSkeleton';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { useAddHint } from '@/features/onboarding/useAddHint';
import { useMutationToast } from '@/hooks/useMutationToast';
import { AddOrImportSheet } from '@/features/sheetImport/AddOrImportSheet';
import {
  filterReducer,
  INITIAL_FILTER_STATE,
  type DirectionFilter,
} from '@/features/transactions/search';
import {
  transactionsMutationKeys,
  useTransactionsPage,
} from '@/features/transactions/useTransactions';
import type { TransactionListItem } from '@/services/transactions/transactionsRepository';

const DIRECTIONS: DirectionFilter[] = ['all', 'RECEIVED', 'PAID'];

/**
 * One list row. Memoized with a stable `onOpen`, so a keystroke, chip tap or toast in the
 * screen no longer re-renders (and re-formats the amount and date of) every mounted row; a row
 * still updates on its own when the language or color scheme changes (its hooks subscribe).
 */
const TransactionListRow = memo(function TransactionListRow({
  tx,
  onOpen,
}: {
  tx: TransactionListItem;
  onOpen: (id: string) => void;
}) {
  return (
    <TransactionRow
      personName={tx.personName}
      amountMinor={tx.amountMinor}
      direction={tx.direction}
      occasionTitle={tx.occasionTitle}
      date={tx.date}
      variant="card"
      onPress={() => onOpen(tx.id)}
    />
  );
});

/**
 * Transactions List (spec US3, DESIGN.md §29/§30, Stitch `transactions_list_canonical`): title-only
 * root header, the record FAB (owner, 2026-12-10), search (person, occasion, note), direction filter
 * in a sheet, TransactionRows newest first, and a floating toast under the header.
 */
export default function TransactionsScreen() {
  const styles = useStyles();
  const fabClearance = useFabClearance();
  const { t } = useTranslation('transactions');
  const colors = useColors();
  const router = useRouter();
  const [state, dispatch] = useReducer(filterReducer, INITIAL_FILTER_STATE);
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const query = useDeferredValue(state.query);
  // SQL-paged transactions for this search + filter: the screen holds the loaded pages only.
  const {
    transactions,
    counts,
    total,
    loading: reading,
    error,
    retry,
    fetchNextPage,
    hasMore,
    isFetchingNextPage,
  } = useTransactionsPage({ query, filters: state.filters });
  const loading = useSkeleton(reading);

  const directionLabel = (value: DirectionFilter) =>
    value === 'all'
      ? t('filter.all')
      : t(value === 'RECEIVED' ? 'direction.received' : 'direction.paid');
  const filterOptions = DIRECTIONS.map((value) => ({
    value,
    label: directionLabel(value),
    count: counts[value],
  }));
  const [filtering, setFiltering] = useState(false);
  const { direction } = state.filters;
  const canFilter = !loading && !error && counts.all > 0;
  const openFilter = () => {
    Keyboard.dismiss();
    setFiltering(true);
  };

  const deleted = useMutationToast(transactionsMutationKeys.archive);
  const openRecord = () => router.push('/transaction/new' as Href);
  // With nothing listed yet, the FAB offers the import too.
  const [adding, setAdding] = useState(false);
  const empty = !loading && !error && counts.all === 0;
  const { hint, dismiss } = useAddHint('transactions', empty);
  const record = () => {
    dismiss();
    if (empty) setAdding(true);
    else openRecord();
  };

  let body;
  if (loading) {
    body = (
      <SkeletonGroup>
        {[0, 1, 2, 3, 4, 5, 6].map((index) => (
          <TransactionRowSkeleton key={index} index={index} variant="card" />
        ))}
      </SkeletonGroup>
    );
  } else if (error) {
    body = (
      <StateView
        icon="alert"
        title={t('loadFailed')}
        action={{ label: t('retry'), onPress: retry }}
      />
    );
  } else if (counts.all === 0) {
    body = <StateView icon="bill" title={t('empty.title')} body={t('empty.body')} />;
  } else if (total === 0) {
    body = (
      <StateView
        icon="search"
        title={t('noResults.title')}
        action={{
          label: t('noResults.clear'),
          onPress: () => dispatch({ type: 'clearAll' }),
        }}
      />
    );
  } else {
    body = null;
  }
  // Rows only when the list state is shown; virtualized (2 000 rows mounted at once took seconds, D5).
  const rows = !loading && !error && transactions.length > 0 ? transactions : [];
  const openTransaction = useCallback(
    (id: string) => router.push(`/transaction/${id}` as Href),
    [router],
  );
  const renderItem = useCallback(
    ({ item }: { item: TransactionListItem }) => (
      <TransactionListRow tx={item} onOpen={openTransaction} />
    ),
    [openTransaction],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('title')} />
      <View style={styles.body}>
        <AppFlatList
          data={rows}
          keyExtractor={(tx) => tx.id}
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
              <View style={styles.tools}>
                <SearchInput
                  value={state.query}
                  onChangeText={(query) => dispatch({ type: 'query', query })}
                  placeholder={t('search.placeholder')}
                  clearAccessibilityLabel={t('form.close')}
                  onFilterPress={canFilter ? openFilter : undefined}
                  filterAccessibilityLabel={t('common:filter.title')}
                  filterActive={direction !== 'all'}
                />
                {direction !== 'all' ? (
                  <FilterPill
                    label={directionLabel(direction)}
                    onClear={() => dispatch({ type: 'chip', direction: 'all' })}
                  />
                ) : null}
              </View>
            </View>
          }
          ListEmptyComponent={body ?? undefined}
          renderItem={renderItem}
        />
        <ToastOverlay>
          <Toast visible={deleted} message={t('toast.deleted')} />
        </ToastOverlay>
        <Fab accessibilityLabel={t('common:add.transaction')} onPress={record} halo={hint} />
      </View>
      {canFilter ? (
        <FilterSheet
          visible={filtering}
          options={filterOptions}
          selected={direction}
          onSelect={(value) => dispatch({ type: 'chip', direction: value })}
          onClose={() => setFiltering(false)}
        />
      ) : null}
      <AddOrImportSheet
        visible={adding}
        onClose={() => setAdding(false)}
        icon="billPlus"
        label={t('common:add.transaction')}
        onAdd={openRecord}
      />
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
  // A state (error, empty, no results) fills the space under the search and sits in its middle.
  centered: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  content: {
    padding: spacing.space4,
  },
  header: {
    paddingBottom: spacing.space4,
  },
  tools: {
    gap: spacing.space4,
  },
  loading: {
    paddingVertical: spacing.space8,
  },
}));
