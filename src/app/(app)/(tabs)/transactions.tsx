import { useRouter, type Href } from 'expo-router';
import { memo, useCallback, useDeferredValue, useMemo, useReducer } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { Fab, FAB_CLEARANCE } from '@/design-system/Fab';
import { FilterChips } from '@/design-system/FilterChips';
import { GroupedRow } from '@/design-system/GroupedRow';
import { SearchInput } from '@/design-system/SearchInput';
import { Toast } from '@/design-system/Toast';
import { TransactionRow } from '@/design-system/TransactionRow';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { useMutationToast } from '@/features/persons/useMutationToast';
import {
  countByDirection,
  filterReducer,
  filterTransactions,
  INITIAL_FILTER_STATE,
  searchIndex,
  type DirectionFilter,
} from '@/features/transactions/search';
import { transactionsMutationKeys, useTransactions } from '@/features/transactions/useTransactions';
import type { TransactionListItem } from '@/services/transactions/transactionsRepository';

const DIRECTIONS: DirectionFilter[] = ['all', 'RECEIVED', 'PAID'];

/**
 * One list row. Memoized with a stable `onOpen`, so a keystroke, chip tap or toast in the
 * screen no longer re-renders (and re-formats the amount and date of) every mounted row; a row
 * still updates on its own when the language or color scheme changes (its hooks subscribe).
 */
const TransactionListRow = memo(function TransactionListRow({
  tx,
  first,
  last,
  onOpen,
}: {
  tx: TransactionListItem;
  first: boolean;
  last: boolean;
  onOpen: (id: string) => void;
}) {
  return (
    <GroupedRow first={first} last={last}>
      <TransactionRow
        personName={tx.personName}
        amountMinor={tx.amountMinor}
        direction={tx.direction}
        occasionTitle={tx.occasionTitle}
        date={tx.date}
        syncState={tx.syncState}
        onPress={() => onOpen(tx.id)}
      />
    </GroupedRow>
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
  const { transactions, loading, error, retry } = useTransactions();
  const [state, dispatch] = useReducer(filterReducer, INITIAL_FILTER_STATE);
  const index = useMemo(() => searchIndex(transactions), [transactions]);
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const query = useDeferredValue(state.query);
  const visible = useMemo(
    () => filterTransactions(transactions, query, state.filters, index),
    [transactions, query, state.filters, index],
  );
  const counts = useMemo(() => countByDirection(transactions), [transactions]);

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
  const record = () => router.push('/transaction/new' as Href);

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
  } else if (transactions.length === 0) {
    body = <EmptyState title={t('empty.title')} body={t('empty.body')} centered />;
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        title={t('noResults.title')}
        actionLabel={t('noResults.clear')}
        onAction={() => dispatch({ type: 'clearAll' })}
        centered
      />
    );
  } else {
    body = null;
  }
  // Rows only when the list state is shown; virtualized (2 000 rows mounted at once took seconds, D5).
  const rows = !loading && !error && visible.length > 0 ? visible : [];
  const lastIndex = rows.length - 1;
  const openTransaction = useCallback(
    (id: string) => router.push(`/transaction/${id}` as Href),
    [router],
  );
  const renderItem = useCallback(
    ({ item, index: i }: { item: TransactionListItem; index: number }) => (
      <TransactionListRow
        tx={item}
        first={i === 0}
        last={i === lastIndex}
        onOpen={openTransaction}
      />
    ),
    [lastIndex, openTransaction],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('title')} />
      <View style={styles.body}>
        <FlatList
          data={rows}
          keyExtractor={(tx) => tx.id}
          contentContainerStyle={[styles.content, rows.length === 0 && styles.contentEmpty]}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          windowSize={7}
          ListHeaderComponent={
            <View style={styles.header}>
              <SearchInput
                value={state.query}
                onChangeText={(query) => dispatch({ type: 'query', query })}
                placeholder={t('search.placeholder')}
                clearAccessibilityLabel={t('form.close')}
              />
              {!loading && !error && transactions.length > 0 ? (
                <FilterChips
                  options={chips}
                  selected={state.filters.direction}
                  onSelect={(direction) => dispatch({ type: 'chip', direction })}
                />
              ) : null}
            </View>
          }
          ListEmptyComponent={body}
          renderItem={renderItem}
        />
        {saved || deleted ? (
          <View style={styles.toast}>
            <Toast visible={saved} message={t('toast.saved')} />
            <Toast visible={deleted} message={t('toast.deleted')} />
          </View>
        ) : null}
        <Fab icon="billPlus" accessibilityLabel={t('common:add.transaction')} onPress={record} />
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
  contentEmpty: {
    flexGrow: 1,
  },
  header: {
    gap: spacing.space4,
    paddingBottom: spacing.space4,
  },
  toast: {
    position: 'absolute',
    top: spacing.space2,
    start: spacing.space4,
    end: spacing.space4,
    gap: spacing.space2,
    zIndex: 10,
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
