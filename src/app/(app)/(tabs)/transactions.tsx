import { useRouter, type Href } from 'expo-router';
import { memo, useCallback, useDeferredValue, useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { Fab, FAB_CLEARANCE } from '@/design-system/Fab';
import { FilterChips } from '@/design-system/FilterChips';
import { FormGroup } from '@/design-system/FormGroup';
import { FormSelector } from '@/design-system/FormSelector';
import { GroupedRow } from '@/design-system/GroupedRow';
import { OptionList } from '@/design-system/OptionList';
import { SearchInput } from '@/design-system/SearchInput';
import { SegmentedControl, type SegmentOption } from '@/design-system/SegmentedControl';
import { Toast } from '@/design-system/Toast';
import { TransactionRow } from '@/design-system/TransactionRow';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { useOccasions } from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { usePersons } from '@/features/persons/usePersons';
import {
  countByDirection,
  filterReducer,
  filterTransactions,
  INITIAL_FILTER_STATE,
  searchIndex,
  type DirectionFilter,
} from '@/features/transactions/search';
import {
  occasionPickerOptions,
  personPickerOptions,
  selectorLabel,
} from '@/features/transactions/TransactionForm';
import { transactionsMutationKeys, useTransactions } from '@/features/transactions/useTransactions';
import type { TransactionListItem } from '@/services/transactions/transactionsRepository';

const DIRECTIONS: DirectionFilter[] = ['all', 'RECEIVED', 'PAID'];

/**
 * One list row. Memoized with a stable `onOpen`, so a keystroke, chip tap, sheet or toast in the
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
 * root header, the record FAB (owner, 2026-12-10), search (person, occasion, note) with the filter action, direction chips
 * with counts, section header, TransactionRows newest first. The filter sheet edits a draft
 * (direction, person, occasion) applied on Apply; chips and sheet share one filter (FR-016).
 */
export default function TransactionsScreen() {
  const styles = useStyles();
  const { t } = useTranslation('transactions');
  const colors = useColors();
  const router = useRouter();
  const { transactions, loading, error, retry } = useTransactions();
  const { persons } = usePersons();
  const { occasions } = useOccasions();
  const [state, dispatch] = useReducer(filterReducer, INITIAL_FILTER_STATE);
  const [picker, setPicker] = useState<'person' | 'occasion' | null>(null);
  const index = useMemo(() => searchIndex(transactions), [transactions]);
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const query = useDeferredValue(state.query);
  const visible = useMemo(
    () => filterTransactions(transactions, query, state.filters, index),
    [transactions, query, state.filters, index],
  );
  const counts = useMemo(() => countByDirection(transactions), [transactions]);
  const draft = state.draft ?? state.filters;

  const directionLabel = (value: DirectionFilter) =>
    value === 'all'
      ? t('filter.all')
      : t(value === 'RECEIVED' ? 'direction.received' : 'direction.paid');
  const chips = DIRECTIONS.map((value) => ({
    value,
    label: t('filter.chip', { label: directionLabel(value), n: counts[value] }),
  }));
  const segments: SegmentOption<DirectionFilter>[] = DIRECTIONS.map((value) => ({
    value,
    label: directionLabel(value),
    dot: value === 'RECEIVED' ? 'received' : value === 'PAID' ? 'paid' : undefined,
  }));
  // `''` = any (filter value `null`).
  const personOptions = useMemo(
    () => [{ value: '', label: t('filter.anyPerson') }, ...personPickerOptions(persons)],
    [persons, t],
  );
  const occasionOptions = useMemo(
    () => occasionPickerOptions(occasions, t('filter.anyOccasion')),
    [occasions, t],
  );

  const saved = useMutationToast(transactionsMutationKeys.save);
  const deleted = useMutationToast(transactionsMutationKeys.archive);
  const record = () => router.push('/transaction/new' as Href);
  const closeSheet = () => {
    setPicker(null);
    dispatch({ type: 'close' });
  };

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
    body = (
      <EmptyState
        title={t('empty.title')}
        body={t('empty.body')}
        actionLabel={t('add')}
        onAction={record}
      />
    );
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        title={t('noResults.title')}
        actionLabel={t('noResults.clear')}
        onAction={() => dispatch({ type: 'clearAll' })}
      />
    );
  } else {
    body = (
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          {t('list.section')}
        </Text>
        <Text style={[styles.caption, { color: colors.textMuted }]}>{t('list.sort')}</Text>
      </View>
    );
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

  let sheetBody;
  if (picker === 'person') {
    sheetBody = (
      <OptionList
        options={personOptions}
        selected={draft.personId ?? ''}
        onSelect={(id) => {
          dispatch({ type: 'draft', patch: { personId: id || null } });
          setPicker(null);
        }}
      />
    );
  } else if (picker === 'occasion') {
    sheetBody = (
      <OptionList
        options={occasionOptions}
        selected={draft.occasionId ?? ''}
        onSelect={(id) => {
          dispatch({ type: 'draft', patch: { occasionId: id || null } });
          setPicker(null);
        }}
      />
    );
  } else {
    sheetBody = (
      <>
        <View style={styles.sheetSection}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('filter.direction')}
          </Text>
          <SegmentedControl
            options={segments}
            selected={draft.direction}
            onSelect={(direction) => dispatch({ type: 'draft', patch: { direction } })}
            accessibilityLabel={t('filter.direction')}
          />
        </View>
        <FormGroup>
          <FormSelector
            icon="user"
            label={t('filter.person')}
            placeholder={t('filter.anyPerson')}
            value={selectorLabel(draft.personId ?? '', personOptions, null, '')}
            onPress={() => setPicker('person')}
          />
          <FormSelector
            icon="confetti"
            label={t('filter.occasion')}
            placeholder={t('filter.anyOccasion')}
            value={selectorLabel(draft.occasionId ?? '', occasionOptions, null, '')}
            onPress={() => setPicker('occasion')}
          />
        </FormGroup>
        <View style={styles.sheetActions}>
          <View style={styles.sheetApply}>
            <Button
              label={t('filter.apply')}
              icon="check"
              onPress={() => dispatch({ type: 'apply' })}
            />
          </View>
          <Button
            label={t('filter.clear')}
            variant="neutral"
            fullWidth={false}
            onPress={() => dispatch({ type: 'clearDraft' })}
          />
        </View>
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('title')} />
      <FlatList
        data={rows}
        keyExtractor={(tx) => tx.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={styles.header}>
            <Toast visible={saved} message={t('toast.saved')} />
            <Toast visible={deleted} message={t('toast.deleted')} />
            <SearchInput
              value={state.query}
              onChangeText={(query) => dispatch({ type: 'query', query })}
              placeholder={t('search.placeholder')}
              clearAccessibilityLabel={t('form.close')}
              onFilterPress={() => dispatch({ type: 'open' })}
              filterAccessibilityLabel={t('filter.action')}
            />
            {!loading && !error && transactions.length > 0 ? (
              <FilterChips
                options={chips}
                selected={state.filters.direction}
                onSelect={(direction) => dispatch({ type: 'chip', direction })}
              />
            ) : null}
            {body}
          </View>
        }
        renderItem={renderItem}
      />
      <Fab icon="billPlus" accessibilityLabel={t('common:add.transaction')} onPress={record} />

      <BottomSheet
        visible={state.draft !== null}
        title={t('filter.title')}
        icon="filter"
        closeAccessibilityLabel={t('form.close')}
        onClose={closeSheet}
      >
        {sheetBody}
      </BottomSheet>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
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
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
