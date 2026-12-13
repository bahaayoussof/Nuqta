import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SyncStateBadge } from '@/design-system/Badge';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { ReceiptCard, ReceiptRow, TransactionHeader } from '@/design-system/ReceiptCard';
import { Toast } from '@/design-system/Toast';
import { createStyles, spacing, useColors, useElevationScheme } from '@/design-system/tokens';
import { useMutationToast } from '@/features/persons/useMutationToast';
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
 * edit + delete (archive, shared Dialog). Missing or archived → `errors.notFound`.
 */
export default function TransactionDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('transactions');
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { transaction: tx, loading } = useTransaction(id);
  const {
    archive,
    archiving,
    errorKey: archiveError,
    reset,
  } = useArchiveTransaction(id, () => router.back());
  const [confirming, setConfirming] = useState(false);
  const saved = useMutationToast(transactionsMutationKeys.save);
  const closeDialog = () => {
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
      <View style={[styles.state, styles.error]}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {t('errors.notFound')}
        </Text>
        <Button
          label={t('details.backToList')}
          variant="secondary"
          fullWidth={false}
          onPress={() => router.dismissTo('/transactions' as Href)}
        />
      </View>
    );
  } else {
    const isReceived = tx.direction === 'RECEIVED';
    const tone = isReceived ? 'received' : 'paid';
    const stateColor = isDark ? (isReceived ? '#35D07F' : '#F26D6D') : colors[tone];

    body = (
      <>
        <Toast visible={saved} message={t('toast.saved')} />
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <ReceiptCard
            amountLabel={t('details.amount')}
            currencyLabel={t('form.currency')}
            amountSlot={
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.amount, { color: stateColor }]}
              >
                {formatAmount(tx.amountMinor, i18n.language === 'en' ? 'en' : 'ar')}
              </Text>
            }
            amountFooter={
              tx.syncState !== 'synced' ? (
                <View style={styles.chipWrap}>
                  <SyncStateBadge state={tx.syncState} />
                </View>
              ) : undefined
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
            {tx.note ? <ReceiptRow label={t('details.note')} value={tx.note} isLast /> : null}
          </ReceiptCard>
        </ScrollView>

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
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.space4,
  },
  amount: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: 56,
    fontWeight: '700',
    lineHeight: 68,
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  chipWrap: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space2,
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
  error: {
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
  },
  errorText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
