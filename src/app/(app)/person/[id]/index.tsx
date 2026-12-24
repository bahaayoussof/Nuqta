import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppFlatList } from '@/components/AppFlatList';
import { Button } from '@/components/Button';
import { Fab, FAB_CLEARANCE } from '@/components/Fab';
import { HeaderCircleButton } from '@/components/HeaderCircleButton';
import { Icon, type IconName } from '@/components/Icon';
import { PersonHeroCard } from '@/features/persons/PersonHeroCard';
import { StateView } from '@/components/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { TransactionCard } from '@/components/TransactionCard';
import {
  createStyles,
  spacing,
  useColors,
  useElevationScheme,
  useHeaderDivider,
} from '@/theme/tokens';
import { useProfile } from '@/features/profile/useProfile';
import { callPerson } from '@/features/persons/callPerson';
import { DeletePersonSheet } from '@/features/persons/DeletePersonSheet';
import { useMutationToast } from '@/hooks/useMutationToast';
import { personsMutationKeys, useArchivePerson, usePerson } from '@/features/persons/usePersons';
import { transactionsMutationKeys } from '@/features/transactions/useTransactions';
import { joinIsolated } from '@/lib/bidi';
import { deriveTotals } from '@/lib/balance';
import { formatNumber } from '@/lib/money';
import { formatPhoneDisplay } from '@/lib/phone';
import { useTimedFlag } from '@/hooks/useTimedFlag';

/** Keeps a phone number's digits and `+` left-to-right inside RTL text (Unicode LRI … PDI). */
const ltr = (text: string) => `⁦${text}⁩`;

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
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useProfile();
  const { person, transactions, transactionsFailed, retryTransactions, loading, error, retry } =
    usePerson(id);
  const { archive, archiving, errorKey: archiveError, reset } = useArchivePerson(id);
  const [confirming, setConfirming] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const saved = useMutationToast(personsMutationKeys.save);
  const transactionSaved = useMutationToast(transactionsMutationKeys.save);
  const transactionDeleted = useMutationToast(transactionsMutationKeys.archive);
  const [callFailed, showCallFailed] = useTimedFlag();
  const phone = person?.phone;
  const call = async () => {
    if (phone && !(await callPerson(phone))) showCallFailed();
  };
  // Each part isolated: a relationship typed in Latin letters must not reorder the phone digits.
  const subtitle = joinIsolated(
    [person?.relationship, phone ? ltr(formatPhoneDisplay(phone)) : null],
    i18n.dir() === 'rtl' ? 'rtl' : 'ltr',
  );

  const back = () => router.back();
  const toList = () => router.dismissTo('/persons' as Href);
  const closeSheet = () => {
    setConfirming(false);
    reset();
  };

  const currency = profile?.currency ?? '';
  const currencyLabel = t(`common:currency.${currency}`, { defaultValue: currency });

  const sortedTransactions = useMemo(
    () => (sortOrder === 'newest' ? transactions : [...transactions].reverse()),
    [transactions, sortOrder],
  );
  const totals = useMemo(
    () => (transactionsFailed ? null : deriveTotals(transactions)),
    [transactions, transactionsFailed],
  );
  // Virtualized like the Transactions list: hundreds of rows mounted at once blanked the screen.
  const rows = !loading && !error && person ? sortedTransactions : [];

  const circleBg = isDark ? 'rgba(255, 255, 255, 0.045)' : colors.surface;
  const circleBorder = isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault;
  const headerIconColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const backArrow: IconName = i18n.dir() === 'rtl' ? 'arrowRight' : 'arrowLeft';

  let body;
  let footer = null;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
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
        {/* Both totals come from the history itself; unread, none show (the failure is below). */}
        <PersonHeroCard
          name={person.name}
          subtitle={subtitle || undefined}
          notes={person.notes}
          totals={totals}
          currencyLabel={currencyLabel}
        />

        <View style={styles.historyHeader}>
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, { color: isDark ? '#F4F7FB' : colors.textPrimary }]}
          >
            {t('history.title')}
            {transactions.length > 0 ? (
              <Text style={[styles.count, { color: colors.textMuted }]}>
                {` (${formatNumber(transactions.length, i18n.language === 'en' ? 'en' : 'ar')})`}
              </Text>
            ) : null}
          </Text>
          <Pressable
            onPress={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
            accessibilityRole="button"
            accessibilityLabel={t(
              sortOrder === 'newest' ? 'history.sortNewest' : 'history.sortOldest',
            )}
            hitSlop={spacing.space2}
            style={({ pressed }) => [
              styles.sortButton,
              {
                backgroundColor: circleBg,
                borderColor: circleBorder,
                opacity: pressed ? 0.75 : 1,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              },
            ]}
          >
            <Icon
              name={sortOrder === 'newest' ? 'arrowDown' : 'arrowUp'}
              size={16}
              color={headerIconColor}
            />
          </Pressable>
        </View>
        {transactionsFailed ? (
          <StateView
            icon="alert"
            title={t('transactions:loadFailed')}
            action={{ label: t('retry'), onPress: retryTransactions }}
          />
        ) : transactions.length === 0 ? (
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
        {person ? (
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
          ListHeaderComponent={body}
          renderItem={({ item: tx }) => (
            <TransactionCard
              personName={tx.personName}
              amountMinor={tx.amountMinor}
              direction={tx.direction}
              occasionTitle={tx.occasionTitle}
              date={tx.date}
              onPress={() => router.push(`/transaction/${tx.id}` as Href)}
            />
          )}
          ListFooterComponent={footer ?? undefined}
          ListFooterComponentStyle={styles.grow}
        />
        <ToastOverlay>
          <Toast visible={saved} message={t('toast.saved')} />
          <Toast visible={callFailed} message={t('details.callFailed')} variant="error" />
          <Toast visible={transactionSaved} message={t('transactions:toast.saved')} />
          <Toast visible={transactionDeleted} message={t('transactions:toast.deleted')} />
        </ToastOverlay>
      </View>

      {!loading && !error && person && !person.archivedAt ? (
        <Fab
          aboveAction
          accessibilityLabel={t('details.addTransaction')}
          onPress={() => router.push(`/transaction/new?personId=${id}` as Href)}
        />
      ) : null}

      {/* One delete: the person goes with all their transactions; the sheet says how many. */}
      {confirming && person ? (
        <DeletePersonSheet
          name={person.name}
          count={transactionsFailed ? null : transactions.length}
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
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
  },
  count: {
    fontWeight: '400',
  },
  sortButton: {
    width: 32,
    height: 32,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  state: {
    paddingVertical: spacing.space8,
  },
}));
