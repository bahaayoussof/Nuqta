import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader, HeaderIconAction } from '@/design-system/AppHeader';
import { Badge, SyncStateBadge } from '@/design-system/Badge';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { EmptyState } from '@/design-system/EmptyState';
import { GroupedRow } from '@/design-system/GroupedRow';
import { NotesCard } from '@/design-system/NotesCard';
import { Toast } from '@/design-system/Toast';
import { TransactionRow } from '@/design-system/TransactionRow';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import {
  occasionsMutationKeys,
  useArchiveOccasion,
  useOccasion,
} from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { transactionsMutationKeys } from '@/features/transactions/useTransactions';
import { formatCalendarDate } from '@/lib/dates';

/**
 * Occasion Details (spec US3/US5, DESIGN.md §33 Occasion Details; Person Details pattern without a
 * balance): detail header (back, title, `type • date`, edit), the linked transactions (005: count
 * badge, TransactionRows newest first, or the empty state), the notes card when notes exist, and
 * the delete (archive) action at the bottom. Not built: Balance Summary, totals,
 * record-transaction action. No BottomNavigation.
 */
export default function OccasionDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('occasions');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { occasion, transactions, transactionCount, loading, error, retry } = useOccasion(id);
  const { archive, archiving, errorKey: archiveError, reset } = useArchiveOccasion(id);
  const [confirming, setConfirming] = useState(false);
  const saved = useMutationToast(occasionsMutationKeys.save);
  const transactionSaved = useMutationToast(transactionsMutationKeys.save);
  const transactionDeleted = useMutationToast(transactionsMutationKeys.archive);

  const subtitle = occasion
    ? [
        t(`types.${occasion.type}`),
        occasion.date ? formatCalendarDate(occasion.date, i18n.language) : null,
      ]
        .filter(Boolean)
        .join(' • ')
    : undefined;

  const toList = () => router.dismissTo('/occasions' as Href);
  const closeDialog = () => {
    setConfirming(false);
    reset();
  };

  // Virtualized like the Transactions list: 672 rows mounted at once kept the screen blank for ~1 s.
  const rows = !loading && !error && occasion ? transactions : [];
  const lastIndex = rows.length - 1;

  let body;
  let footer = null;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
  } else if (error || !occasion) {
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
        <Toast visible={transactionSaved} message={t('transactions:toast.saved')} />
        <Toast visible={transactionDeleted} message={t('transactions:toast.deleted')} />

        <View style={styles.historyTitle}>
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, { color: colors.textPrimary }]}
          >
            {t('history.title')}
          </Text>
          <Badge label={t('history.count', { n: transactionCount })} tone="info" />
        </View>
        {transactions.length === 0 ? (
          <EmptyState title={t('history.empty.title')} body={t('history.empty.body')} />
        ) : null}
      </>
    );
    footer = (
      <View style={styles.footer}>
        {occasion.notes ? (
          <NotesCard title={t('details.notesTitle')} text={occasion.notes} />
        ) : null}

        {occasion.archivedAt ? null : (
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
        title={occasion?.title ?? ''}
        subtitle={subtitle}
        marker={<SyncStateBadge state={occasion?.syncState} />}
        onBack={() => router.back()}
        backAccessibilityLabel={t('details.back')}
        trailing={
          occasion && !occasion.archivedAt ? (
            <HeaderIconAction
              icon="pen"
              accessibilityLabel={t('details.edit')}
              onPress={() => router.push(`/occasion/${id}/edit` as Href)}
            />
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
  historyTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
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
  // Pinned to the bottom when the content is short; after the notes when it is long.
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
