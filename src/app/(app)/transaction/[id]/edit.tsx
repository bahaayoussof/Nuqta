import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { DiscardSheet } from '@/components/DiscardSheet';
import { TransactionHeader } from '@/components/ReceiptCard';
import { StateView } from '@/components/StateView';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { useOccasions } from '@/features/occasions/useOccasions';
import { usePersons } from '@/features/persons/usePersons';
import { transactionFormValues } from '@/features/transactions/schemas';
import { TransactionForm } from '@/features/transactions/TransactionForm';
import { useSaveTransaction, useTransaction } from '@/features/transactions/useTransactions';

/**
 * Edit Transaction (spec US4, DESIGN.md §26): the Record form pre-filled with every field. A stored
 * archived person/occasion stays selected with `form.archivedSuffix` until another active one is
 * picked (US4 #3); the save is field-scoped (data-model §3). No BottomNavigation.
 */
export default function EditTransactionScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('transactions');
  const colors = useColors();
  const router = useRouter();
  const { transaction: tx, loading, error, retry: retryTransaction } = useTransaction(id);
  const {
    persons,
    loading: personsLoading,
    error: personsError,
    retry: retryPersons,
  } = usePersons();
  const {
    occasions,
    loading: occasionsLoading,
    error: occasionsError,
    retry: retryOccasions,
  } = useOccasions();
  const { save, saving, errorKey } = useSaveTransaction(id, () => router.back());

  const guard = useLeaveGuard(() => router.back());

  const notFound = error === 'errors.notFound';
  const retry = () => {
    if (error) retryTransaction();
    if (personsError) retryPersons();
    if (occasionsError) retryOccasions();
  };

  let body;
  if (loading || personsLoading || occasionsLoading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (!tx || personsError || occasionsError) {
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
    body = (
      <TransactionForm
        initialValues={transactionFormValues(tx)}
        persons={persons}
        occasions={occasions}
        archivedPerson={tx.personArchived ? { id: tx.personId, label: tx.personName } : null}
        archivedOccasion={
          tx.occasionArchived && tx.occasionId
            ? { id: tx.occasionId, label: tx.occasionTitle ?? '' }
            : null
        }
        saveLabel={t('form.save')}
        onSubmit={save}
        pending={saving}
        errorKey={errorKey}
        onDirtyChange={guard.onDirtyChange}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <TransactionHeader
        variant="close"
        title={t('form.titleEdit')}
        onPress={guard.close}
        accessibilityLabel={t('form.close')}
      />
      {body}
      <DiscardSheet {...guard.sheet} />
    </View>
  );
}

const useStyles = createStyles(() => ({
  screen: {
    flex: 1,
  },
  state: {
    paddingVertical: spacing.space8,
  },
}));
