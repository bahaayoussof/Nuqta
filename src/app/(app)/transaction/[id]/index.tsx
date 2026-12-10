import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/design-system/AppHeader';
import { Badge, SyncStateBadge } from '@/design-system/Badge';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { FormGroup } from '@/design-system/FormGroup';
import { FormSelector } from '@/design-system/FormSelector';
import { NotesCard } from '@/design-system/NotesCard';
import { Toast } from '@/design-system/Toast';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { useMutationToast } from '@/features/persons/useMutationToast';
import {
  transactionsMutationKeys,
  useArchiveTransaction,
  useTransaction,
} from '@/features/transactions/useTransactions';
import { formatCalendarDate } from '@/lib/dates';
import { formatAmount } from '@/lib/money';

/**
 * Transaction Details (spec US4, DESIGN.md §31, Stitch `transaction_details`): detail header,
 * amount card (amount + currency + direction badge), person (→ Person Details) / occasion / date
 * info rows, note card when present, sync badge, edit + delete (archive, shared Dialog). Missing or
 * archived → `errors.notFound` with the way back. No BottomNavigation.
 */
export default function TransactionDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('transactions');
  const colors = useColors();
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
    const tone = tx.direction === 'RECEIVED' ? 'received' : 'paid';
    body = (
      <>
        <Toast visible={saved} message={t('toast.saved')} />
        <View style={[styles.amountCard, { backgroundColor: colors.surface }]}>
          <Text style={[styles.caption, { color: colors.textMuted }]}>{t('details.amount')}</Text>
          <View style={styles.amountLine}>
            <Text style={[styles.amount, { color: colors[tone] }]}>
              {formatAmount(tx.amountMinor, i18n.language === 'en' ? 'en' : 'ar')}
            </Text>
            <Text style={[styles.currency, { color: colors.textSecondary }]}>
              {t('form.currency')}
            </Text>
          </View>
          <View style={styles.badges}>
            <Badge label={t(`direction.${tone}`)} tone={tone} />
            <SyncStateBadge state={tx.syncState} />
          </View>
        </View>

        <FormGroup>
          <FormSelector
            icon="user"
            label={t('details.person')}
            value={tx.personName}
            placeholder={t('details.person')}
            trailingLabel={t('details.profile')}
            onPress={() => router.push(`/person/${tx.personId}` as Href)}
          />
          <FormSelector
            icon="confetti"
            label={t('details.occasion')}
            value={tx.occasionTitle}
            placeholder={t('details.noOccasion')}
          />
          <FormSelector
            icon="calendar"
            label={t('details.date')}
            value={formatCalendarDate(tx.date, i18n.language)}
            placeholder={t('details.date')}
          />
        </FormGroup>

        {tx.note ? <NotesCard title={t('details.note')} text={tx.note} /> : null}

        <View style={styles.actions}>
          <Button
            label={t('details.edit')}
            onPress={() => router.push(`/transaction/${id}/edit` as Href)}
          />
          <Button
            label={t('details.delete')}
            variant="destructive-outline"
            onPress={() => setConfirming(true)}
          />
        </View>
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="detail"
        title={t('details.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('details.back')}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.space4 }]}
      >
        {body}
      </ScrollView>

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
  content: {
    flexGrow: 1,
    gap: spacing.space4,
    padding: spacing.space4,
  },
  amountCard: {
    alignItems: 'center',
    gap: spacing.space2,
    padding: spacing.space6,
    borderRadius: radius.lg,
  },
  amountLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.space2,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountLarge.fontSize,
    fontWeight: t.typography.amountLarge.fontWeight,
    lineHeight: t.typography.amountLarge.lineHeight,
    letterSpacing: t.typography.amountLarge.letterSpacing,
    fontVariant: ['tabular-nums'],
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    lineHeight: t.typography.bodyStrong.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  badges: {
    flexDirection: 'row',
    gap: spacing.space2,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  // Pinned to the bottom when the content is short (§31).
  actions: {
    marginTop: 'auto',
    gap: spacing.space3,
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
}));
