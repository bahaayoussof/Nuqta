import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppScrollView } from '@/components/AppScrollView';
import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/BottomSheet';
import {
  ReceiptAmount,
  ReceiptCard,
  ReceiptRow,
  TransactionHeader,
} from '@/components/ReceiptCard';
import { StateView } from '@/components/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { createStyles, spacing, useColors, useElevationScheme } from '@/theme/tokens';
import { useMutationToast } from '@/hooks/useMutationToast';
import {
  transactionsMutationKeys,
  useArchiveTransaction,
  useTransaction,
} from '@/features/transactions/useTransactions';
import { formatCalendarDate } from '@/lib/dates';
import { formatAmount } from '@/lib/money';

/**
 * Transaction Details (spec US4, DESIGN.md §31, Receipt redesign): detail header, shared ReceiptCard
 * (state-colored amount + status chip, person / occasion / date / optional note / profile link),
 * edit + delete (archive, shared BottomSheet). Missing or archived → `errors.notFound`.
 */
export default function TransactionDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('transactions');
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { transaction: tx, loading, error, retry } = useTransaction(id);
  const notFound = error === 'errors.notFound';
  const {
    archive,
    archiving,
    errorKey: archiveError,
    reset,
  } = useArchiveTransaction(id, () => router.back());
  const [confirming, setConfirming] = useState(false);
  const saved = useMutationToast(transactionsMutationKeys.save);
  const closeSheet = () => {
    setConfirming(false);
    reset();
  };

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (!tx) {
    // Missing or archived. After this screen's own delete the refetch fails but keeps the old
    // data, so the transaction stays on screen until `back` instead of flashing "not found".
    body = (
      <StateView
        icon={notFound ? 'bill' : 'alert'}
        title={t(notFound ? 'errors.notFound' : 'loadFailed')}
        action={{
          label: t(notFound ? 'details.backToList' : 'retry'),
          onPress: notFound ? () => router.dismissTo('/transactions' as Href) : retry,
        }}
      />
    );
  } else {
    const isReceived = tx.direction === 'RECEIVED';
    const tone = isReceived ? 'received' : 'paid';
    const stateColor = isDark ? (isReceived ? '#35D07F' : '#F26D6D') : colors[tone];

    body = (
      <>
        <View style={styles.scroll}>
          <AppScrollView
            contentContainerStyle={styles.scrollContent}
            onScrollBeginDrag={hideToasts}
          >
            <ReceiptCard
              amountLabel={t('details.amount')}
              currencyLabel={t('form.currency')}
              tone={tone}
              amountSlot={
                <ReceiptAmount
                  value={formatAmount(tx.amountMinor, i18n.language === 'en' ? 'en' : 'ar')}
                  color={stateColor}
                />
              }
            >
              <ReceiptRow
                label={t('details.person')}
                value={tx.personName}
                onPress={() => router.push(`/person/${tx.personId}` as Href)}
              />
              <ReceiptRow
                label={t('details.occasion')}
                value={tx.occasionTitle}
                placeholder={t('details.noOccasion')}
              />
              <ReceiptRow
                label={t('details.date')}
                value={formatCalendarDate(tx.date, i18n.language)}
                isLast={!tx.note}
              />
              {tx.note ? (
                <ReceiptRow label={t('details.note')} value={tx.note} wholeText isLast />
              ) : null}
            </ReceiptCard>
          </AppScrollView>
          <ToastOverlay>
            <Toast visible={saved} message={t('toast.saved')} />
          </ToastOverlay>
        </View>

        <View style={[styles.actions, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.actionSlot}>
            <Button
              label={t('details.edit')}
              onPress={() => router.push(`/transaction/${id}/edit` as Href)}
              borderRadius={16}
              gradientColors={isDark ? ['#FFFFFF', '#E8EEF6'] : undefined}
              textColor={isDark ? '#0B0F17' : undefined}
            />
          </View>
          <View style={styles.actionSlot}>
            <Button
              label={t('details.delete')}
              variant="destructive-outline"
              onPress={() => setConfirming(true)}
              borderRadius={16}
              borderColor={isDark ? 'rgba(242, 109, 109, 0.55)' : colors.destructive}
              textColor={isDark ? '#F26D6D' : colors.destructive}
            />
          </View>
        </View>
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <TransactionHeader
        variant="back"
        title={t('details.title')}
        onPress={() => router.back()}
        accessibilityLabel={t('details.back')}
      />
      {body}

      <BottomSheet
        visible={confirming}
        title={t('delete.title')}
        message={t('delete.body')}
        closeAccessibilityLabel={t('delete.cancel')}
        onClose={closeSheet}
        primaryAction={{
          label: t('delete.confirm'),
          onPress: archive,
          loading: archiving,
          tone: 'destructive',
        }}
        cancelLabel={t('delete.cancel')}
        errorText={archiveError && !archiving ? t(archiveError) : null}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.space4,
  },
  actions: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: 12,
  },
  actionSlot: {
    flex: 1,
  },
  state: {
    paddingVertical: spacing.space8,
  },
}));
