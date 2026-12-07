import { useRouter, type Href } from 'expo-router';
import {
  Check,
  PartyPopper,
  Plus,
  ReceiptText,
  SlidersHorizontal,
  User,
} from 'lucide-react-native';
import { useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { FilterChips } from '@/design-system/FilterChips';
import { FormGroup } from '@/design-system/FormGroup';
import { FormSelector } from '@/design-system/FormSelector';
import { OptionList } from '@/design-system/OptionList';
import { SearchInput } from '@/design-system/SearchInput';
import { SegmentedControl, type SegmentOption } from '@/design-system/SegmentedControl';
import { Toast } from '@/design-system/Toast';
import { TransactionRow } from '@/design-system/TransactionRow';
import {
  fontFamily,
  hairlineWidth,
  radius,
  spacing,
  typography,
  useColors,
} from '@/design-system/tokens';
import { useOccasions } from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { usePersons } from '@/features/persons/usePersons';
import { SyncStatusIndicator } from '@/features/sync/SyncStatusIndicator';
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

const DIRECTIONS: DirectionFilter[] = ['all', 'RECEIVED', 'PAID'];

/**
 * Transactions List (spec US3, DESIGN.md §29/§30, Stitch `transactions_list_canonical`): root header
 * with the record action, search (person, occasion, note) with the filter action, direction chips
 * with counts, section header, TransactionRows newest first. The filter sheet edits a draft
 * (direction, person, occasion) applied on Apply; chips and sheet share one filter (FR-016).
 */
export default function TransactionsScreen() {
  const { t } = useTranslation('transactions');
  const colors = useColors();
  const router = useRouter();
  const { transactions, loading, error, retry } = useTransactions();
  const { persons } = usePersons();
  const { occasions } = useOccasions();
  const [state, dispatch] = useReducer(filterReducer, INITIAL_FILTER_STATE);
  const [picker, setPicker] = useState<'person' | 'occasion' | null>(null);
  const index = useMemo(() => searchIndex(transactions), [transactions]);
  const visible = filterTransactions(transactions, state.query, state.filters, index);
  const counts = countByDirection(transactions);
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
  const personOptions = [
    { value: '', label: t('filter.anyPerson') },
    ...personPickerOptions(persons),
  ];
  const occasionOptions = occasionPickerOptions(occasions, t('filter.anyOccasion'));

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
            icon={User}
            label={t('filter.person')}
            placeholder={t('filter.anyPerson')}
            value={selectorLabel(draft.personId ?? '', personOptions, null, '')}
            onPress={() => setPicker('person')}
          />
          <FormSelector
            icon={PartyPopper}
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
              icon={Check}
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
      <AppHeader
        variant="root"
        title={t('title')}
        subtitle={t('subtitle')}
        leadingIcon={ReceiptText}
        trailing={
          <Button label={t('add')} icon={Plus} size="compact" fullWidth={false} onPress={record} />
        }
      />
      <SyncStatusIndicator />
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
        ItemSeparatorComponent={() => (
          <View style={{ height: hairlineWidth, backgroundColor: colors.divider }} />
        )}
        renderItem={({ item: tx, index }) => (
          <View
            style={[
              { backgroundColor: colors.surface },
              index === 0 && styles.groupFirst,
              index === lastIndex && styles.groupLast,
            ]}
          >
            <TransactionRow
              personName={tx.personName}
              amountMinor={tx.amountMinor}
              direction={tx.direction}
              occasionTitle={tx.occasionTitle}
              date={tx.date}
              syncState={tx.syncState}
              onPress={() => router.push(`/transaction/${tx.id}` as Href)}
            />
          </View>
        )}
      />

      <BottomSheet
        visible={state.draft !== null}
        title={t('filter.title')}
        icon={SlidersHorizontal}
        closeAccessibilityLabel={t('form.close')}
        onClose={closeSheet}
      >
        {sheetBody}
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
