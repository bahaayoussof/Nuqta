import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppFlatList } from '@/components/AppFlatList';
import { Button } from '@/components/Button';
import { CountedTitle } from '@/components/CountedTitle';
import { Fab, FAB_CLEARANCE } from '@/components/Fab';
import { HeaderCircleButton } from '@/components/HeaderCircleButton';
import { RowCard } from '@/components/RowCard';
import { SkeletonGroup } from '@/components/Skeleton';
import { TransactionRowSkeleton } from '@/components/TransactionRow';
import { type IconName } from '@/components/Icon';
import { useOpenScreen } from '@/features/navigation/useOpenScreen';
import { HISTORY_PREFETCH_SCREENS } from '@/features/transactions/queries';
import { PersonHeroCard } from '@/features/persons/PersonHeroCard';
import { SortButton } from '@/components/SortButton';
import { StateView } from '@/components/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { TransactionCard } from '@/components/TransactionCard';
import { useSkeleton } from '@/hooks/useSkeleton';
import { createStyles, spacing, useColors, useHeaderDivider } from '@/theme/tokens';
import { useProfile } from '@/features/profile/useProfile';
import { callPerson } from '@/features/persons/callPerson';
import { DeletePersonSheet } from '@/features/persons/DeletePersonSheet';
import { personSubtitle } from '@/features/persons/subtitle';
import { useMutationToast } from '@/hooks/useMutationToast';
import { useArchivePerson, usePerson } from '@/features/persons/usePersons';
import { transactionsMutationKeys } from '@/features/transactions/useTransactions';
import { useTimedFlag } from '@/hooks/useTimedFlag';

/**
 * Person Details: minimal circle-action header, full-width hero card with ليك and عليك,
 * sortable transaction history in card surfaces, floating add-transaction FAB, notes, and delete
 * action at the bottom. No BottomNavigation.
 */
export default function PersonDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('persons');
  const colors = useColors();
  const headerDividerStyle = useHeaderDivider();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const open = useOpenScreen();
  const { profile } = useProfile();
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const {
    person,
    transactions,
    summary,
    transactionsFailed,
    retryTransactions,
    loading: reading,
    error,
    retry,
    fetchMore,
  } = usePerson(id, sortOrder);
  const loading = useSkeleton(reading);
  const { archive, archiving, errorKey: archiveError, reset } = useArchivePerson(id);
  const [confirming, setConfirming] = useState(false);
  const transactionDeleted = useMutationToast(transactionsMutationKeys.archive);
  const [callFailed, showCallFailed] = useTimedFlag();
  const phone = person?.phone;
  const call = async () => {
    if (phone && !(await callPerson(phone))) showCallFailed();
  };
  const subtitle = personSubtitle(person ?? {}, i18n.dir() === 'rtl' ? 'rtl' : 'ltr');

  const back = () => router.back();
  const toList = () => router.dismissTo('/persons' as Href);
  const closeSheet = () => {
    setConfirming(false);
    reset();
  };

  const currency = profile?.currency ?? '';
  const currencyLabel = t(`common:currency.${currency}`, { defaultValue: currency });

  // Summed in SQL over all their transactions, not over the pages read so far (audit Jan 1, M3).
  const totals = useMemo(
    () =>
      transactionsFailed || summary === null
        ? null
        : { receivedMinor: summary.receivedMinor, paidMinor: summary.paidMinor },
    [summary, transactionsFailed],
  );
  const count = summary?.count ?? 0;
  // Virtualized like the Transactions list: hundreds of rows mounted at once blanked the screen.
  // The rows come a page at a time, in the picked order, the next well before the end.
  // A history that could not be read in full (rows or totals) shows none of it, as before.
  const rows = !loading && !error && person && !transactionsFailed ? transactions : [];

  const backArrow: IconName = i18n.dir() === 'rtl' ? 'arrowRight' : 'arrowLeft';

  let body;
  let footer = null;
  if (loading) {
    body = (
      <>
        <PersonHeroCard loading name="" totals={null} currencyLabel={currencyLabel} />
        <View style={styles.historyHeader}>
          <CountedTitle title={t('history.title')} count={0} />
        </View>
        <SkeletonGroup>
          {[0, 1, 2, 3, 4].map((index) => (
            <RowCard key={index}>
              <TransactionRowSkeleton index={index} />
            </RowCard>
          ))}
        </SkeletonGroup>
      </>
    );
  } else if (error || !person) {
    const notFound = error === 'errors.notFound';
    body = (
      <StateView
        icon={notFound ? 'users' : 'alert'}
        title={t(notFound ? 'errors.notFound' : 'loadFailed')}
        action={{
          label: t(notFound ? 'details.backToList' : 'retry'),
          onPress: notFound ? toList : retry,
        }}
      />
    );
  } else {
    body = (
      <>
        {/* Both totals cover their whole history; unread, none show (the failure is below). */}
        <PersonHeroCard
          name={person.name}
          subtitle={subtitle || undefined}
          notes={person.notes}
          totals={totals}
          currencyLabel={currencyLabel}
        />

        <View style={styles.historyHeader}>
          <CountedTitle title={t('history.title')} count={count} />
          <SortButton
            order={sortOrder}
            onPress={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
            accessibilityLabel={t(
              sortOrder === 'newest' ? 'history.sortNewest' : 'history.sortOldest',
            )}
          />
        </View>
        {transactionsFailed ? (
          <StateView
            icon="alert"
            title={t('transactions:loadFailed')}
            action={{ label: t('retry'), onPress: retryTransactions }}
          />
        ) : count === 0 ? (
          <StateView icon="bill" title={t('history.empty.title')} body={t('history.empty.body')} />
        ) : null}
      </>
    );
    footer = (
      <View style={styles.footer}>
        {person.archivedAt ? null : (
          <View style={styles.delete}>
            <Button
              label={t('details.delete')}
              variant="destructive-outline"
              onPress={() => setConfirming(true)}
            />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + spacing.space2,
            paddingBottom: spacing.space2,
            backgroundColor: colors.background,
          },
          headerDividerStyle,
        ]}
      >
        <HeaderCircleButton
          icon={backArrow}
          accessibilityLabel={t('details.back')}
          onPress={back}
        />
        {person && !loading ? (
          <View style={styles.topBarTrailing}>
            {person.archivedAt ? null : (
              <HeaderCircleButton
                icon="pen"
                accessibilityLabel={t('details.edit')}
                onPress={() => router.push(`/person/${id}/edit` as Href)}
              />
            )}
            {phone ? (
              <HeaderCircleButton
                icon="phone"
                accessibilityLabel={t('details.call')}
                onPress={call}
              />
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.list}>
        <AppFlatList
          data={rows}
          keyExtractor={(tx) => tx.id}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + spacing.space4 },
          ]}
          initialNumToRender={12}
          windowSize={7}
          onScrollBeginDrag={hideToasts}
          onEndReached={fetchMore}
          onEndReachedThreshold={HISTORY_PREFETCH_SCREENS}
          ListHeaderComponent={body}
          // An error alone on the page sits in its middle, as on the other pages.
          ListHeaderComponentStyle={error || !person ? styles.grow : undefined}
          renderItem={({ item: tx }) => (
            <TransactionCard
              personName={tx.personName}
              amountMinor={tx.amountMinor}
              direction={tx.direction}
              occasionTitle={tx.occasionTitle}
              date={tx.date}
              onPress={() => open(`/transaction/${tx.id}`)}
            />
          )}
          ListFooterComponent={footer ?? undefined}
          ListFooterComponentStyle={styles.grow}
        />
        <ToastOverlay>
          <Toast visible={callFailed} message={t('details.callFailed')} variant="error" />
          <Toast visible={transactionDeleted} message={t('transactions:toast.deleted')} />
        </ToastOverlay>
      </View>

      {!loading && !error && person && !person.archivedAt ? (
        <Fab
          aboveAction
          accessibilityLabel={t('details.addTransaction')}
          onPress={() => open(`/transaction/new?personId=${id}`)}
        />
      ) : null}

      {/* One delete: the person goes with all their transactions; the sheet says how many. */}
      {confirming && person ? (
        <DeletePersonSheet
          name={person.name}
          count={transactionsFailed || summary === null ? null : count}
          onRetryCount={retryTransactions}
          deleting={archiving}
          errorText={archiveError && !archiving ? t(archiveError) : null}
          onCancel={closeSheet}
          onDelete={archive}
        />
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.space4,
  },
  topBarTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  content: {
    flexGrow: 1,
  },
  historyHeader: {
    marginTop: 24,
    paddingStart: 20,
    // The button lines up with the cards below.
    paddingEnd: spacing.space4,
    minHeight: 32,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.space3,
  },
  // Notes and delete; grows so the delete stays pinned to the bottom of a short screen.
  footer: {
    flexGrow: 1,
    gap: spacing.space4,
    paddingTop: spacing.space6,
    paddingHorizontal: spacing.space4,
  },
  grow: {
    flexGrow: 1,
  },
  // Pinned to the bottom when the content is short; after the history when it is long (DA7).
  // The padding keeps the last row or the notes clear of the FAB, which sits above this button.
  delete: {
    marginTop: 'auto',
    paddingTop: FAB_CLEARANCE - spacing.space4,
  },
}));
