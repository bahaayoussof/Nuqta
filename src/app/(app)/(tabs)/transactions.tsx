import { useRouter, type Href } from 'expo-router';
import {
  memo,
  useCallback,
  useDeferredValue,
  useReducer,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View, type ViewInstance } from 'react-native';

import { AppFlatList } from '@/design-system/AppFlatList';
import { AppHeader } from '@/design-system/AppHeader';
import { Fab, FAB_CLEARANCE, FAB_SIZE } from '@/design-system/Fab';
import { FilterChips } from '@/design-system/FilterChips';
import { SearchInput } from '@/design-system/SearchInput';
import { StateView } from '@/design-system/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/design-system/Toast';
import { TransactionRow } from '@/design-system/TransactionRow';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { AddOrImportSheet } from '@/features/sheetImport/AddOrImportSheet';
import { SectionTour } from '@/features/onboarding/SectionTour';
import { useMutationToast } from '@/features/persons/useMutationToast';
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
  rowRef,
}: {
  tx: TransactionListItem;
  onOpen: (id: string) => void;
  /** Tour target, on the first row only. */
  rowRef?: RefObject<ViewInstance | null>;
}) {
  return (
    <TransactionRow
      ref={rowRef}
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
 * root header, the record FAB (owner, 2026-12-10), search (person, occasion, note), direction chips
 * with counts, TransactionRows newest first, and a floating toast under the header.
 */
export default function TransactionsScreen() {
  const styles = useStyles();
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
    loading,
    error,
    retry,
    fetchNextPage,
    hasMore,
    isFetchingNextPage,
  } = useTransactionsPage({ query, filters: state.filters });

  const directionLabel = (value: DirectionFilter) =>
    value === 'all'
      ? t('filter.all')
      : t(value === 'RECEIVED' ? 'direction.received' : 'direction.paid');
  const chips = DIRECTIONS.map((value) => ({
    value,
    label: t('filter.chip', { label: directionLabel(value), n: counts[value] }),
  }));

  const saved = useMutationToast(transactionsMutationKeys.save);
  const deleted = useMutationToast(transactionsMutationKeys.archive);
  const openRecord = () => router.push('/transaction/new' as Href);
  // With nothing listed yet, the FAB offers the import too.
  const [adding, setAdding] = useState(false);
  const empty = !loading && !error && counts.all === 0;
  const record = () => (empty ? setAdding(true) : openRecord());
  const addRef = useRef<ViewInstance>(null);
  const searchRef = useRef<ViewInstance>(null);
  const rowRef = useRef<ViewInstance>(null);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.loading} />;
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
  // The first row carries the tour's transaction-row target.
  const renderItem = useCallback(
    ({ item, index }: { item: TransactionListItem; index: number }) => (
      <TransactionListRow
        tx={item}
        onOpen={openTransaction}
        rowRef={index === 0 ? rowRef : undefined}
      />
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
          contentContainerStyle={[styles.content, !loading && rows.length === 0 && styles.centered]}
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
              {/* Search and chips: one tour target. */}
              <View ref={searchRef} collapsable={false} style={styles.tools}>
                <SearchInput
                  value={state.query}
                  onChangeText={(query) => dispatch({ type: 'query', query })}
                  placeholder={t('search.placeholder')}
                  clearAccessibilityLabel={t('form.close')}
                />
                {!loading && !error && counts.all > 0 ? (
                  <FilterChips
                    options={chips}
                    selected={state.filters.direction}
                    onSelect={(direction) => dispatch({ type: 'chip', direction })}
                  />
                ) : null}
              </View>
            </View>
          }
          ListEmptyComponent={body ?? undefined}
          renderItem={renderItem}
        />
        <ToastOverlay>
          <Toast visible={saved} message={t('toast.saved')} />
          <Toast visible={deleted} message={t('toast.deleted')} />
        </ToastOverlay>
        <Fab ref={addRef} accessibilityLabel={t('common:add.transaction')} onPress={record} />
      </View>
      <AddOrImportSheet
        visible={adding}
        onClose={() => setAdding(false)}
        icon="billPlus"
        label={t('common:add.transaction')}
        onAdd={openRecord}
      />
      <SectionTour
        id="transactions"
        ready={!loading && !error}
        steps={[
          {
            target: addRef,
            title: t('common:tour.transactions.add.title'),
            body: t('common:tour.transactions.add.body'),
            radius: FAB_SIZE / 2,
          },
          {
            target: searchRef,
            title: t('common:tour.transactions.search.title'),
            body: t('common:tour.transactions.search.body'),
            radius: radius.md, // SearchInput corners
          },
          rows.length > 0 && {
            target: rowRef,
            title: t('common:tour.transactions.row.title'),
            body: t('common:tour.transactions.row.body'),
            radius: radius.md, // TransactionRow card corners
          },
        ]}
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
    paddingBottom: FAB_CLEARANCE,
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
