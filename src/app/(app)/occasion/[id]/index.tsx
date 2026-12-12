import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { AppFlatList } from '@/design-system/AppFlatList';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { EmptyState } from '@/design-system/EmptyState';
import { Icon, type IconName } from '@/design-system/Icon';
import { NotesCard } from '@/design-system/NotesCard';
import { OccasionHeroCard } from '@/design-system/OccasionHeroCard';
import { hideToasts, Toast, ToastOverlay } from '@/design-system/Toast';
import { TransactionRow } from '@/design-system/TransactionRow';
import {
  componentSize,
  createStyles,
  icon,
  spacing,
  useColors,
  useElevationScheme,
} from '@/design-system/tokens';
import { useProfile } from '@/features/profile/useProfile';
import {
  occasionsMutationKeys,
  useArchiveOccasion,
  useOccasion,
} from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { transactionsMutationKeys } from '@/features/transactions/useTransactions';
import { formatCalendarDate } from '@/lib/dates';

function HeaderCircleButton({
  icon: iconName,
  accessibilityLabel,
  onPress,
  isDark,
  iconColor,
  borderColor,
  backgroundColor,
}: {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  isDark: boolean;
  iconColor: string;
  borderColor: string;
  backgroundColor: string;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={spacing.space1}
      style={({ pressed }) => [
        styles.headerCircle,
        {
          backgroundColor,
          borderColor,
          opacity: pressed ? (isDark ? 0.75 : 0.85) : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <Icon name={iconName} size={icon.size - spacing.space1} color={iconColor} />
    </Pressable>
  );
}

/**
 * Occasion Details: minimal circle-action header, full-width hero card with total amount and stats,
 * sortable transaction history in card surfaces, floating add-transaction FAB, notes, and delete
 * action at the bottom. No BottomNavigation.
 */
export default function OccasionDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('occasions');
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useProfile();
  const { occasion, transactions, loading, error, retry } = useOccasion(id);
  const { archive, archiving, errorKey: archiveError, reset } = useArchiveOccasion(id);
  const [confirming, setConfirming] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const saved = useMutationToast(occasionsMutationKeys.save);
  const transactionSaved = useMutationToast(transactionsMutationKeys.save);
  const transactionDeleted = useMutationToast(transactionsMutationKeys.archive);

  const subtitle = occasion
    ? [
        t(`types.${occasion.type}`),
        occasion.date ? formatCalendarDate(occasion.date, i18n.language) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  const back = () => router.back();
  const toList = () => router.dismissTo('/occasions' as Href);
  const closeDialog = () => {
    setConfirming(false);
    reset();
  };

  const currency = profile?.currency ?? '';
  const currencyLabel = t(`common:currency.${currency}`, { defaultValue: currency });

  const totalMinor = useMemo(() => {
    let sum = 0n;
    for (const tx of transactions) {
      sum += BigInt(tx.amountMinor);
    }
    return sum;
  }, [transactions]);

  const sortedTransactions = useMemo(
    () => (sortOrder === 'newest' ? transactions : [...transactions].reverse()),
    [transactions, sortOrder],
  );
  // Virtualized like the Transactions list: hundreds of rows mounted at once blanked the screen.
  const rows = !loading && !error && occasion ? sortedTransactions : [];

  const circleBg = isDark ? 'rgba(255, 255, 255, 0.045)' : colors.surface;
  const circleBorder = isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault;
  const headerIconColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const backArrow: IconName = i18n.dir() === 'rtl' ? 'arrowRight' : 'arrowLeft';

  let body;
  let footer = null;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (error || !occasion) {
    const notFound = error === 'errors.notFound';
    body = (
      <View style={[styles.state, styles.error, styles.padded]}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {t(notFound ? 'errors.notFound' : error === 'errors.network' ? error : 'loadFailed')}
        </Text>
        <Button
          label={t(notFound ? 'details.backToList' : 'retry')}
          variant="secondary"
          fullWidth={false}
          onPress={notFound ? toList : retry}
        />
      </View>
    );
  } else {
    body = (
      <>
        <OccasionHeroCard
          title={occasion.title}
          subtitle={subtitle || undefined}
          type={occasion.type}
          totalMinor={totalMinor}
          currencyLabel={currencyLabel}
          transactionCount={transactions.length}
          lastTransactionDate={transactions[0]?.date}
        />

        <View style={styles.historyHeader}>
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, { color: isDark ? '#F4F7FB' : colors.textPrimary }]}
          >
            {t('history.title')}
          </Text>
          <Pressable
            onPress={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
            accessibilityRole="button"
            accessibilityLabel={t(
              sortOrder === 'newest' ? 'history.sortNewest' : 'history.sortOldest',
            )}
            hitSlop={spacing.space1}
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
        {transactions.length === 0 ? (
          <View style={styles.emptyWrap}>
            <EmptyState title={t('history.empty.title')} body={t('history.empty.body')} />
          </View>
        ) : null}
      </>
    );
    footer = (
      <View style={styles.footer}>
        {occasion.notes ? (
          <NotesCard title={t('details.notesTitle')} text={occasion.notes} />
        ) : null}

        {occasion.archivedAt ? null : (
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
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.space2 }]}>
        <HeaderCircleButton
          icon={backArrow}
          accessibilityLabel={t('details.back')}
          onPress={back}
          isDark={isDark}
          iconColor={headerIconColor}
          borderColor={circleBorder}
          backgroundColor={circleBg}
        />
        {occasion && !occasion.archivedAt ? (
          <HeaderCircleButton
            icon="pen"
            accessibilityLabel={t('details.edit')}
            onPress={() => router.push(`/occasion/${id}/edit` as Href)}
            isDark={isDark}
            iconColor={headerIconColor}
            borderColor={circleBorder}
            backgroundColor={circleBg}
          />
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
            <View
              style={[
                styles.txCardShell,
                {
                  boxShadow: isDark
                    ? '0 10px 24px rgba(0, 0, 0, 0.32)'
                    : '0 4px 12px rgba(15, 23, 42, 0.06)',
                },
              ]}
            >
              <View
                style={[
                  styles.txCard,
                  {
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.045)' : colors.borderDefault,
                    backgroundColor: isDark ? '#121A24' : colors.surface,
                  },
                ]}
              >
                {isDark ? (
                  <Svg style={StyleSheet.absoluteFill} accessible={false}>
                    <Defs>
                      <LinearGradient id="occasionTxCardBg" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#151E2A" />
                        <Stop offset="1" stopColor="#121A24" />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill="url(#occasionTxCardBg)" />
                  </Svg>
                ) : null}
                <TransactionRow
                  personName={tx.personName}
                  amountMinor={tx.amountMinor}
                  direction={tx.direction}
                  occasionTitle={tx.occasionTitle}
                  date={tx.date}
                  onPress={() => router.push(`/transaction/${tx.id}` as Href)}
                />
              </View>
            </View>
          )}
          ListFooterComponent={footer}
          ListFooterComponentStyle={styles.grow}
        />
        <ToastOverlay>
          <Toast visible={saved} message={t('toast.saved')} />
          <Toast visible={transactionSaved} message={t('transactions:toast.saved')} />
          <Toast visible={transactionDeleted} message={t('transactions:toast.deleted')} />
        </ToastOverlay>
      </View>

      {!loading && !error && occasion && !occasion.archivedAt ? (
        <Pressable
          onPress={() => router.push(`/transaction/new?occasionId=${id}` as Href)}
          accessibilityRole="button"
          accessibilityLabel={t('details.addTransaction')}
          style={({ pressed }) => [
            styles.fab,
            {
              bottom: insets.bottom + spacing.space4 + componentSize.buttonHeight + spacing.space4,
              opacity: pressed ? 0.9 : 1,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            },
          ]}
        >
          <View style={styles.fabInner}>
            <Svg style={StyleSheet.absoluteFill} accessible={false}>
              <Defs>
                <LinearGradient id="occasionFabBg" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#FFFFFF" />
                  <Stop offset="1" stopColor="#E8EEF6" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#occasionFabBg)" />
            </Svg>
            <Icon name="plus" size={icon.size} color="#0B0F17" />
          </View>
        </Pressable>
      ) : null}

      <Dialog
        visible={confirming}
        title={t('delete.title')}
        description={t('delete.body')}
        cancelLabel={t('delete.cancel')}
        confirmLabel={t('delete.confirm')}
        onCancel={closeDialog}
        onConfirm={archive}
        confirmLoading={archiving}
        errorText={archiveError && !archiving ? t(archiveError) : null}
      />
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
  headerCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexGrow: 1,
  },
  padded: {
    paddingHorizontal: spacing.space4,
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
    fontWeight: '700',
    lineHeight: 22,
  },
  sortButton: {
    width: 32,
    height: 32,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    marginTop: spacing.space3,
    paddingHorizontal: spacing.space4,
  },
  txCardShell: {
    marginTop: 12,
    marginHorizontal: 16,
    borderRadius: 20,
  },
  txCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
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
  // Pinned to the bottom when the content is short; after the history when it is long.
  delete: {
    marginTop: 'auto',
  },
  state: {
    paddingVertical: spacing.space8,
  },
  error: {
    alignItems: 'center',
    gap: spacing.space3,
  },
  errorText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    start: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    boxShadow: '0 12px 26px rgba(0, 0, 0, 0.55)',
  },
  fabInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
