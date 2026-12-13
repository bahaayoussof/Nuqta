import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/design-system/EmptyState';
import { Icon } from '@/design-system/Icon';
import { TransactionHeader } from '@/design-system/ReceiptCard';
import {
  createStyles,
  elevation,
  hairlineWidth,
  radius,
  SheetScope,
  spacing,
  useColors,
  useElevationScheme,
} from '@/design-system/tokens';
import { useOccasions } from '@/features/occasions/useOccasions';
import { PersonForm } from '@/features/persons/PersonForm';
import { usePersons, useSavePerson } from '@/features/persons/usePersons';
import {
  initialOccasionId,
  initialPersonId,
  transactionDefaultValues,
} from '@/features/transactions/schemas';
import { recordScreenState, TransactionForm } from '@/features/transactions/TransactionForm';
import { useSaveTransaction } from '@/features/transactions/useTransactions';

/**
 * Add transaction (spec US1, DESIGN.md §26, Stitch `add_transaction`). With no active person
 * the screen renders as a content-sized bottom sheet with the shared EmptyState; tapping Add
 * person stacks the add-person sheet on top in the same shell and returns with the new person
 * selected.
 */
export default function NewTransactionScreen() {
  const { personId, occasionId } = useLocalSearchParams<{
    personId?: string;
    occasionId?: string;
  }>();
  const { t, i18n } = useTranslation('transactions');
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { persons, loading: personsLoading } = usePersons();
  const { occasions, loading: occasionsLoading } = useOccasions();
  const { save, saving, errorKey } = useSaveTransaction(undefined, () => router.back());

  const [addingPerson, setAddingPerson] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState<string | undefined>(undefined);
  const {
    save: savePerson,
    saving: savingPerson,
    errorKey: personErrorKey,
  } = useSavePerson(undefined, (person) => {
    setSelectedPersonId(person.id);
    setAddingPerson(false);
  });

  const isLoading = personsLoading || occasionsLoading;
  const showEmptySheet = isLoading || recordScreenState(persons) === 'noPersons';

  const headerDividerColor = isDark ? 'rgba(255, 255, 255, 0.07)' : colors.sheetDivider;
  const closeBg = isDark ? 'rgba(255, 255, 255, 0.06)' : colors.sheetCardSubtle;

  const renderSheetHeader = (title: string, closeLabel: string, onClose: () => void) => (
    <>
      <View
        style={[styles.handle, { backgroundColor: colors.sheetHandle }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <View style={[styles.sheetHeader, { borderBottomColor: headerDividerColor }]}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          hitSlop={spacing.space2}
          style={({ pressed }) => [
            styles.closeCircle,
            { backgroundColor: closeBg },
            pressed && styles.pressed,
          ]}
        >
          <Icon name="close" size={18} color={colors.textPrimary} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.sheetTitle, { color: colors.textPrimary }]}>
          {title}
        </Text>
      </View>
    </>
  );

  return (
    <>
      {showEmptySheet ? (
        <View style={styles.sheetRoot}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
            onPress={() => router.back()}
            accessible={false}
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.sheetSurface,
                paddingBottom: insets.bottom,
                ...elevation.sheet[scheme],
              },
            ]}
          >
            {renderSheetHeader(t('form.titleNew'), t('form.close'), () => router.back())}
            <SheetScope.Provider value>
              {isLoading ? (
                <ActivityIndicator color={colors.primary} style={styles.state} />
              ) : (
                <EmptyState
                  icon="user"
                  title={t('noPersons.title')}
                  body={t('noPersons.body')}
                  actionLabel={t('noPersons.add')}
                  onAction={() => setAddingPerson(true)}
                />
              )}
            </SheetScope.Provider>
          </View>
        </View>
      ) : (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
          <TransactionHeader
            variant="close"
            title={t('form.titleNew')}
            onPress={() => router.back()}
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
          />
        </View>
      )}

      <Modal
        visible={addingPerson}
        transparent
        animationType="slide"
        onRequestClose={() => setAddingPerson(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.sheetRoot, { direction: i18n.dir() }]}
        >
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
            onPress={() => setAddingPerson(false)}
            accessible={false}
          />
          <View
            style={[
              styles.sheet,
              styles.personSheet,
              {
                backgroundColor: colors.sheetSurface,
                ...elevation.sheet[scheme],
              },
            ]}
          >
            {renderSheetHeader(
              t('persons:form.addTitle'),
              t('persons:form.close'),
              () => setAddingPerson(false),
            )}
            <SheetScope.Provider value>
              <PersonForm
                onSubmit={savePerson}
                pending={savingPerson}
                errorKey={personErrorKey}
              />
            </SheetScope.Provider>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  personSheet: {
    height: '90%',
  },
  handle: {
    alignSelf: 'center',
    width: spacing.space10,
    height: spacing.space1 + 2,
    borderRadius: radius.full,
    marginTop: spacing.space3,
    marginBottom: spacing.space1,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space5,
    paddingTop: spacing.space2,
    paddingBottom: 14,
    borderBottomWidth: hairlineWidth,
  },
  closeCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  sheetTitle: {
    fontFamily: t.fontFamily,
    fontSize: 18,
    fontWeight: '500',
    flexShrink: 1,
  },
  state: {
    paddingVertical: spacing.space8,
  },
}));
