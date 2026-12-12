import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { TransactionHeader } from '@/design-system/ReceiptCard';
import { EmptyState } from '@/design-system/EmptyState';
import { spacing, useColors } from '@/design-system/tokens';
import { useOccasions } from '@/features/occasions/useOccasions';
import { usePersons } from '@/features/persons/usePersons';
import {
  initialOccasionId,
  initialPersonId,
  transactionDefaultValues,
} from '@/features/transactions/schemas';
import { recordScreenState, TransactionForm } from '@/features/transactions/TransactionForm';
import { useSaveTransaction } from '@/features/transactions/useTransactions';

/**
 * Add transaction (spec US1, DESIGN.md §26, Stitch `add_transaction`). With no active person
 * the form is replaced by the "add the person first" state. Saved locally (synced by the engine), then
 * back to the caller, which shows `toast.saved`. No BottomNavigation.
 */
export default function NewTransactionScreen() {
  const { personId, occasionId } = useLocalSearchParams<{
    personId?: string;
    occasionId?: string;
  }>();
  const { t } = useTranslation('transactions');
  const colors = useColors();
  const router = useRouter();
  const { persons, loading: personsLoading } = usePersons();
  const { occasions, loading: occasionsLoading } = useOccasions();
  const { save, saving, errorKey } = useSaveTransaction(undefined, () => router.back());

  let body;
  if (personsLoading || occasionsLoading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (recordScreenState(persons) === 'noPersons') {
    body = (
      <EmptyState
        title={t('noPersons.title')}
        body={t('noPersons.body')}
        actionLabel={t('noPersons.add')}
        onAction={() => router.replace('/person/new' as Href)}
      />
    );
  } else {
    body = (
      <TransactionForm
        initialValues={transactionDefaultValues(
          initialPersonId(persons, personId),
          initialOccasionId(occasions, occasionId),
        )}
        persons={persons}
        occasions={occasions}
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
        title={t('form.titleNew')}
        onPress={() => router.back()}
        accessibilityLabel={t('form.close')}
      />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  state: {
    paddingVertical: spacing.space8,
  },
});
