import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { DiscardSheet } from '@/components/DiscardSheet';
import { TransactionHeader } from '@/components/ReceiptCard';
import { StateView } from '@/components/StateView';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { useOccasions } from '@/features/occasions/useOccasions';
import { AddPersonSheet } from '@/features/persons/AddPersonSheet';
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
 * the screen renders as a content-sized bottom sheet with the shared StateView; tapping Add
 * person stacks the add-person sheet on top in the same shell and returns with the new person
 * selected.
 */
export default function NewTransactionScreen() {
  const { personId, occasionId } = useLocalSearchParams<{
    personId?: string;
    occasionId?: string;
  }>();
  const { t } = useTranslation('transactions');
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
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
  const { save, saving, errorKey } = useSaveTransaction(undefined, () => router.back());

  const [addingPerson, setAddingPerson] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState<string | undefined>(undefined);
  const guard = useLeaveGuard(() => router.back());

  const isLoading = personsLoading || occasionsLoading;
  // A list that could not be read is not "no people yet" (audit Dec 24, #25).
  const failed = personsError !== null || occasionsError !== null;
  // A retry keeps the sheet up with its spinner; the first read shows none.
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    if (personsError) retryPersons();
    if (occasionsError) retryOccasions();
  };
  const showEmptySheet =
    failed || (isLoading ? retrying : recordScreenState(persons) === 'noPersons');

  return (
    <>
      <BottomSheet
        visible={showEmptySheet}
        title={t('form.titleNew')}
        closeAccessibilityLabel={t('form.close')}
        onClose={() => router.back()}
      >
        {isLoading ? (
          <ActivityIndicator color={colors.primary} style={styles.state} />
        ) : failed ? (
          <StateView
            compact
            icon="alert"
            title={t('form.loadFailed')}
            action={{ label: t('retry'), onPress: retry }}
          />
        ) : (
          <StateView
            compact
            icon="users"
            title={t('noPersons.title')}
            body={t('noPersons.body')}
            action={{ label: t('noPersons.add'), onPress: () => setAddingPerson(true) }}
          />
        )}
      </BottomSheet>
      {/* Still reading, for a few milliseconds: nothing yet. A sheet with a spinner here rose and
          fell again each first time the form opened (Zaki, Dec 30). */}
      {showEmptySheet || isLoading ? null : (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
          <TransactionHeader
            variant="close"
            title={t('form.titleNew')}
            onPress={guard.close}
            accessibilityLabel={t('form.close')}
          />
          <TransactionForm
            initialValues={transactionDefaultValues(
              selectedPersonId ?? initialPersonId(persons, personId),
              initialOccasionId(occasions, occasionId),
            )}
            persons={persons}
            occasions={occasions}
            saveLabel={t('form.save')}
            onSubmit={save}
            pending={saving}
            errorKey={errorKey}
            onDirtyChange={guard.onDirtyChange}
          />
          <DiscardSheet {...guard.sheet} />
        </View>
      )}

      <AddPersonSheet
        visible={addingPerson}
        onClose={() => setAddingPerson(false)}
        onAdded={(person) => {
          setSelectedPersonId(person.id);
          setAddingPerson(false);
        }}
      />
    </>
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
