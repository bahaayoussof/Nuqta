import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader, HeaderIconAction } from '@/design-system/AppHeader';
import { Badge, SyncStateBadge } from '@/design-system/Badge';
import { BalanceSummary } from '@/design-system/BalanceSummary';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { EmptyState } from '@/design-system/EmptyState';
import { GroupedRow } from '@/design-system/GroupedRow';
import { NotesCard } from '@/design-system/NotesCard';
import { Toast } from '@/design-system/Toast';
import { TransactionRow } from '@/design-system/TransactionRow';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { useAuth } from '@/features/auth/useAuth';
import { callPerson } from '@/features/persons/callPerson';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { personsMutationKeys, useArchivePerson, usePerson } from '@/features/persons/usePersons';
import { transactionsMutationKeys } from '@/features/transactions/useTransactions';
import { useTimedFlag } from '@/lib/useTimedFlag';

/** Keeps a phone number's digits and `+` left-to-right inside RTL text (Unicode LRI … PDI). */
const ltr = (text: string) => `⁦${text}⁩`;

/**
 * Person Details (spec US3–US5, DESIGN.md §28, Stitch `person_details_canonical`): detail header
 * (back, name, `relationship • phone`, edit, call when a phone exists — DA2/DA5), derived balance
 * summary, 005: record CTA (active persons only) and the transaction history (count badge, newest
 * first, TransactionRows), notes card when notes exist (DA3), and the delete (archive) action at
 * the bottom (DA7). No BottomNavigation.
 */
export default function PersonDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('persons');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useAuth();
  const { person, balance, balanceError, retryBalance, transactions, loading, error, retry } =
    usePerson(id);
  const { archive, archiving, errorKey: archiveError, reset } = useArchivePerson(id);
  const [confirming, setConfirming] = useState(false);
  const saved = useMutationToast(personsMutationKeys.save);
  const transactionSaved = useMutationToast(transactionsMutationKeys.save);
  const transactionDeleted = useMutationToast(transactionsMutationKeys.archive);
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

  // Virtualized like the Transactions list: hundreds of rows mounted at once blanked the screen.
  const rows = !loading && !error && person ? transactions : [];
  const lastIndex = rows.length - 1;

  let body;
  let footer = null;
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
        <Toast visible={transactionSaved} message={t('transactions:toast.saved')} />
        <Toast visible={transactionDeleted} message={t('transactions:toast.deleted')} />
        {balance ? (
          <BalanceSummary
            balanceMinor={balance.balanceMinor}
            status={balance.status}
            currencyLabel={currencyLabel}
          />
        ) : (
          // Balance query failed: say so, never show a zero (PR #2 review).
          <View style={styles.error}>
            <Text style={[styles.errorText, { color: colors.textSecondary }]}>
              {t(balanceError === 'errors.network' ? balanceError : 'details.balanceFailed')}
            </Text>
            <Button
              label={t('retry')}
              variant="secondary"
              fullWidth={false}
              onPress={retryBalance}
            />
          </View>
        )}

        {person.archivedAt ? null : (
          <Button
            label={t('details.record', { name: person.name.trim().split(/\s+/)[0] })}
            icon="add"
            onPress={() => router.push(`/transaction/new?personId=${id}` as Href)}
          />
        )}

        <View style={styles.historyHeader}>
          <View style={styles.historyTitle}>
            <Text
              accessibilityRole="header"
              style={[styles.sectionTitle, { color: colors.textPrimary }]}
            >
              {t('history.title')}
            </Text>
            <Badge label={t('history.count', { n: transactions.length })} tone="info" />
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>{t('history.sort')}</Text>
        </View>
        {transactions.length === 0 ? (
          <EmptyState title={t('history.empty.title')} body={t('history.empty.body')} />
        ) : null}
      </>
    );
    footer = (
      <View style={styles.footer}>
        {person.notes ? <NotesCard title={t('details.notesTitle')} text={person.notes} /> : null}

        {person.archivedAt ? null : (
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
      <AppHeader
        variant="detail"
        title={person?.name ?? ''}
        subtitle={subtitle || undefined}
        marker={<SyncStateBadge state={person?.syncState} />}
        onBack={back}
        backAccessibilityLabel={t('details.back')}
        trailing={
          person ? (
            <>
              {person.archivedAt ? null : (
                <HeaderIconAction
                  icon="pen"
                  accessibilityLabel={t('details.edit')}
                  onPress={() => router.push(`/person/${id}/edit` as Href)}
                />
              )}
              {phone ? (
                <HeaderIconAction
                  icon="phone"
                  accessibilityLabel={t('details.call')}
                  onPress={call}
                />
              ) : null}
            </>
          ) : undefined
        }
      />
      <FlatList
        data={rows}
        keyExtractor={(tx) => tx.id}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.space4 }]}
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={[styles.header, rows.length > 0 && styles.headerBeforeRows]}>{body}</View>
        }
        renderItem={({ item: tx, index }) => (
          <GroupedRow first={index === 0} last={index === lastIndex}>
            <TransactionRow
              personName={tx.personName}
              amountMinor={tx.amountMinor}
              direction={tx.direction}
              occasionTitle={tx.occasionTitle}
              date={tx.date}
              syncState={tx.syncState}
              onPress={() => router.push(`/transaction/${tx.id}` as Href)}
            />
          </GroupedRow>
        )}
        ListFooterComponent={footer}
        ListFooterComponentStyle={styles.grow}
      />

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
    padding: spacing.space4,
  },
  header: {
    gap: spacing.space4,
  },
  headerBeforeRows: {
    paddingBottom: spacing.space4,
  },
  // Notes and delete; grows so the delete stays pinned to the bottom of a short screen.
  footer: {
    flexGrow: 1,
    gap: spacing.space4,
    paddingTop: spacing.space4,
  },
  grow: {
    flexGrow: 1,
  },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.space2,
  },
  historyTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    flexShrink: 1,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
