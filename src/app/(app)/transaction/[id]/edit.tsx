import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { TransactionHeader } from '@/design-system/ReceiptCard';
import { StateView } from '@/design-system/StateView';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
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
  const { transaction: tx, loading } = useTransaction(id);
  const { persons, loading: personsLoading } = usePersons();
  const { occasions, loading: occasionsLoading } = useOccasions();
  const { save, saving, errorKey } = useSaveTransaction(id, () => router.back());

  let body;
  if (loading || personsLoading || occasionsLoading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (!tx) {
    body = (
      <StateView
        icon="bill"
        title={t('errors.notFound')}
        action={{
          label: t('details.backToList'),
          onPress: () => router.dismissTo('/transactions' as Href),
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
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <TransactionHeader
        variant="close"
        title={t('form.titleEdit')}
        onPress={() => router.back()}
        accessibilityLabel={t('form.close')}
      />
      {body}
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
