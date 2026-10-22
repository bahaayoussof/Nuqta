import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { NotebookText, Pencil, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader, HeaderIconAction } from '@/design-system/AppHeader';
import { BalanceSummary } from '@/design-system/BalanceSummary';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { EmptyState } from '@/design-system/EmptyState';
import { FormGroup } from '@/design-system/FormGroup';
import { Toast } from '@/design-system/Toast';
import { fontFamily, icon, spacing, typography, useColors } from '@/design-system/tokens';
import { useAuth } from '@/features/auth/useAuth';
import { callPerson } from '@/features/persons/callPerson';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { personsMutationKeys, useArchivePerson, usePerson } from '@/features/persons/usePersons';
import { useTimedFlag } from '@/lib/useTimedFlag';

/** Keeps a phone number's digits and `+` left-to-right inside RTL text (Unicode LRI … PDI). */
const ltr = (text: string) => `⁦${text}⁩`;

/**
 * Person Details (spec US3–US5, DESIGN.md §28, Stitch `person_details_canonical`): detail header
 * (back, name, `relationship • phone`, edit, call when a phone exists — DA2/DA5), derived balance
 * summary, transaction history (always empty until the Transactions feature — real data only, no
 * mock rows), notes card when notes exist (DA3), and the delete (archive) action at the bottom
 * (DA7). Not built: record-transaction CTA (Transactions feature). No BottomNavigation.
 */
export default function PersonDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('persons');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useAuth();
  const { person, balanceMinor, status, transactions, loading, error, retry } = usePerson(id);
  const { archive, archiving, errorKey: archiveError, reset } = useArchivePerson(id);
  const [confirming, setConfirming] = useState(false);
  const saved = useMutationToast(personsMutationKeys.save);
  const [callFailed, showCallFailed] = useTimedFlag();
  const phone = person?.phone;
  const call = async () => {
    if (phone && !(await callPerson(phone))) showCallFailed();
  };
  const subtitle = [person?.relationship, phone ? ltr(phone) : null].filter(Boolean).join(' • ');

  const back = () => router.back();
  const toList = () => router.dismissTo('/persons' as Href);
  const closeDialog = () => {
    setConfirming(false);
    reset();
  };

  const currency = profile?.currency ?? '';
  const currencyLabel = t(`common:currency.${currency}`, { defaultValue: currency });

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (error || !person) {
    const notFound = error === 'errors.notFound';
    body = (
      <View style={[styles.state, styles.error]}>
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
        <Toast visible={saved} message={t('toast.saved')} />
        <Toast visible={callFailed} message={t('details.callFailed')} variant="error" />
        <BalanceSummary balanceMinor={balanceMinor} status={status} currencyLabel={currencyLabel} />

        <Text
          accessibilityRole="header"
          style={[styles.sectionTitle, { color: colors.textPrimary }]}
        >
          {t('history.title')}
        </Text>
        {transactions.length === 0 ? (
          <EmptyState title={t('history.empty.title')} body={t('history.empty.body')} />
        ) : null}

        {person.notes ? (
          <FormGroup>
            <View style={styles.notes}>
              <View style={styles.notesTitleRow}>
                <NotebookText
                  size={icon.size - spacing.space2}
                  strokeWidth={icon.strokeWidth}
                  color={colors.textMuted}
                />
                <Text
                  accessibilityRole="header"
                  style={[styles.sectionTitle, { color: colors.textPrimary }]}
                >
                  {t('details.notesTitle')}
                </Text>
              </View>
              <Text style={[styles.notesText, { color: colors.textSecondary }]}>
                {person.notes}
              </Text>
            </View>
          </FormGroup>
        ) : null}

        {person.archivedAt ? null : (
          <View style={styles.delete}>
            <Button
              label={t('details.delete')}
              variant="destructive-outline"
              onPress={() => setConfirming(true)}
            />
          </View>
        )}
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="detail"
        title={person?.name ?? ''}
        subtitle={subtitle || undefined}
        onBack={back}
        backAccessibilityLabel={t('details.back')}
        trailing={
          person ? (
            <>
              {person.archivedAt ? null : (
                <HeaderIconAction
                  icon={Pencil}
                  accessibilityLabel={t('details.edit')}
                  onPress={() => router.push(`/person/${id}/edit` as Href)}
                />
              )}
              {phone ? (
                <HeaderIconAction
                  icon={Phone}
                  accessibilityLabel={t('details.call')}
                  onPress={call}
                />
              ) : null}
            </>
          ) : undefined
        }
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: spacing.space4,
    padding: spacing.space4,
  },
  sectionTitle: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  // `flex-start`: a stretched Text aligns by its first strong character (Latin notes in RTL).
  notes: {
    alignItems: 'flex-start',
    gap: spacing.space2,
    padding: spacing.space4,
  },
  notesTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
  notesText: {
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
  },
  // Pinned to the bottom when the content is short; after the history when it is long (DA7).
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
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    textAlign: 'center',
  },
});
