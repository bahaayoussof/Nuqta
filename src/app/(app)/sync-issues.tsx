import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { EmptyState } from '@/design-system/EmptyState';
import { createStyles, hairlineWidth, radius, spacing, useColors } from '@/design-system/tokens';
import {
  issueTitle,
  reRead,
  type SyncIssue,
  type SyncIssueAction,
  syncIssueErrorKey,
  syncIssueView,
  useSyncIssues,
} from '@/features/sync/useSyncIssues';
import { countedSyncKey } from '@/features/sync/useSyncStatus';
import { formatCalendarDate } from '@/lib/dates';
import { formatAmount, formatNumber } from '@/lib/money';
import type { DiscardPlan, Entity, ServerRow } from '@/services/local/accountStore';

const FIELDS: Record<Entity, string[]> = {
  person: ['name', 'phone', 'relationship', 'notes'],
  occasion: ['title', 'type', 'occasion_date', 'notes'],
  transaction: [
    'amount_minor',
    'person_id',
    'occasion_id',
    'direction',
    'transaction_date',
    'note',
  ],
};

/** 006: the discard dialog in view — plan evaluated when Discard is tapped (FR-022b). */
type DiscardState = { entityId: string; entity: Entity; plan: DiscardPlan };

type Values = Record<string, unknown>;

/**
 * Needs Attention (T044, contracts/ui-states.md, DESIGN.md §43 Sync state): one card per blocked
 * record with its reason and actions. Discard and Use saved version always confirm in the shared
 * Dialog; Keep mine / Use saved re-read the server first — offline or missing → inline error under
 * that card, nothing changes. Local data stays as it is in every failure (ADR-026).
 */
export default function SyncIssuesScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation('sync');
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    issues,
    serverRows,
    loading,
    listFailed,
    refetch,
    run,
    running,
    errorKey,
    errorEntityId,
    store,
  } = useSyncIssues();
  const [discard, setDiscard] = useState<DiscardState | null>(null);
  const language = i18n.language === 'ar' ? 'ar' : 'en';
  const [savedConfirm, setSavedConfirm] = useState<{ issue: SyncIssue; row: ServerRow } | null>(
    null,
  );
  const [peek, setPeek] = useState<{ id: string; error: string | null } | null>(null);

  const act = (action: SyncIssueAction, entityId: string, expected?: DiscardPlan) => {
    setPeek(null);
    run({ action, entityId, expected });
  };

  /** Never-confirmed person/occasion: the dialog depends on its dependents now (006 FR-022b). */
  const openDiscard = async (issue: SyncIssue) => {
    try {
      const plan: DiscardPlan =
        store && issue.entity !== 'transaction'
          ? await store.discardPlan(issue.entityId)
          : { kind: 'n/a' };
      setPeek(null);
      setDiscard({ entityId: issue.entityId, entity: issue.entity, plan });
    } catch (e) {
      setPeek({ id: issue.entityId, error: syncIssueErrorKey(e, 'discard') });
    }
  };

  const confirmDiscard = () => {
    if (discard) {
      const { plan } = discard;
      act('discard', discard.entityId, plan.kind === 'n/a' ? undefined : plan);
    }
    setDiscard(null);
  };

  const display = (field: string, value: unknown, issue?: SyncIssue) => {
    if (value === null || value === undefined || value === '') return t('issues.emptyValue');
    if (field === 'type') return t(`occasions:types.${String(value)}`);
    if (field === 'occasion_date' || field === 'transaction_date')
      return formatCalendarDate(String(value), i18n.language);
    if (field === 'amount_minor') return formatAmount(Number(value), language);
    if (field === 'direction') return t(`transactions:direction.${String(value).toLowerCase()}`);
    if (field === 'person_id' || field === 'occasion_id')
      return issue?.refNames[String(value)] ?? t('issues.emptyValue');
    return String(value);
  };

  /** Use saved version: fetch the current server values first, then confirm with them shown. */
  const openUseSaved = async (issue: SyncIssue) => {
    if (!store) return;
    setPeek({ id: issue.entityId, error: null });
    try {
      setSavedConfirm({ issue, row: await reRead(store, issue.entityId) });
      setPeek(null);
    } catch (e) {
      setPeek({ id: issue.entityId, error: syncIssueErrorKey(e, 'useSaved') });
    }
  };

  const fieldList = (issue: SyncIssue, mode: 'compare' | 'saved' | 'mine') => {
    const before: Values =
      serverRows[issue.entityId] ??
      (issue.record.server_snapshot ? (JSON.parse(issue.record.server_snapshot) as Values) : {});
    return (
      <View style={[styles.fields, { borderColor: colors.borderDefault }]}>
        {mode === 'compare' ? (
          <View style={styles.fieldRow}>
            <View style={styles.fieldLabel} />
            <Text style={[styles.columnHead, { color: colors.textMuted }]}>
              {t('issues.yourChange')}
            </Text>
            <Text style={[styles.columnHead, { color: colors.textMuted }]}>
              {t('issues.savedVersion')}
            </Text>
          </View>
        ) : null}
        {FIELDS[issue.entity].map((field) => {
          const changed = issue.changedFields.includes(field);
          return (
            <View
              key={field}
              style={[
                styles.fieldRow,
                changed && mode === 'compare' && [styles.changed, { borderColor: colors.warning }],
              ]}
            >
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                {t(`field.${field}`)}
              </Text>
              {mode !== 'saved' ? (
                <Text
                  style={[
                    styles.fieldValue,
                    changed && styles.strong,
                    { color: colors.textPrimary },
                  ]}
                >
                  {display(field, issue.record[field], issue)}
                </Text>
              ) : null}
              {mode !== 'mine' ? (
                <Text style={[styles.fieldValue, { color: colors.textPrimary }]}>
                  {display(field, before[field], issue)}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    );
  };

  const card = (issue: SyncIssue) => {
    const view = syncIssueView(issue);
    const name = issueTitle(issue, language);
    const inlineError =
      peek?.id === issue.entityId && peek.error
        ? peek.error
        : errorEntityId === issue.entityId
          ? errorKey
          : null;
    const button = (action: SyncIssueAction | 'edit') => {
      const label = {
        retry: t('issues.retry'),
        discard: t('issues.discard'),
        edit: t('issues.edit'),
        keepMine: issue.kind === 'archive' ? t('issues.keepMineDelete') : t('issues.keepMine'),
        useSaved: t('issues.useSaved'),
      }[action];
      const onPress = {
        retry: () => act('retry', issue.entityId),
        discard: () => void openDiscard(issue),
        edit: () => router.push(`/${issue.entity}/${issue.entityId}/edit` as Href),
        keepMine: () => act('keepMine', issue.entityId),
        useSaved: () => void openUseSaved(issue),
      }[action];
      return (
        <View key={action} style={styles.action}>
          <Button
            label={label}
            variant={action === 'discard' ? 'destructive-outline' : 'secondary'}
            size="compact"
            disabled={running || (peek?.id === issue.entityId && !peek.error)}
            onPress={onPress}
          />
        </View>
      );
    };

    return (
      <View
        key={issue.entityId}
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.borderDefault },
        ]}
      >
        <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>{t(view.reasonKey)}</Text>
        {view.fields ? fieldList(issue, view.fields) : null}
        {view.fields === 'compare' ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t('conflict.keepMineHint')}
          </Text>
        ) : null}
        {issue.reason === 'conflict' ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t('help.singleDevice')}
          </Text>
        ) : null}
        <View style={styles.actions}>{view.actions.map(button)}</View>
        {inlineError ? (
          <Text accessibilityRole="alert" style={[styles.caption, { color: colors.error }]}>
            {t(inlineError)}
          </Text>
        ) : null}
      </View>
    );
  };

  let body;
  if (loading) body = <ActivityIndicator color={colors.primary} style={styles.loading} />;
  else if (listFailed)
    body = (
      <EmptyState
        title={t('issues.loadFailed')}
        actionLabel={t('issues.retry')}
        onAction={() => void refetch()}
      />
    );
  else if (issues.length === 0) body = <EmptyState title={t('issues.empty')} />;
  else body = issues.map(card);

  const savedValues = savedConfirm
    ? FIELDS[savedConfirm.issue.entity]
        .map((f) => `${t(`field.${f}`)}: ${display(f, savedConfirm.row[f], savedConfirm.issue)}`)
        .join('\n')
    : '';
  const plan = discard?.plan;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="detail"
        title={t('issues.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('persons:details.back')}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing.space6 + insets.bottom }]}
      >
        {body}
      </ScrollView>

      <Dialog
        visible={plan?.kind === 'n/a' || plan?.kind === 'simple'}
        title={t('discard.title')}
        description={t('discard.body')}
        cancelLabel={t('issues.cancel')}
        confirmLabel={t('discard.confirm')}
        onCancel={() => setDiscard(null)}
        onConfirm={confirmDiscard}
      />
      <Dialog
        visible={plan?.kind === 'cascade'}
        title={t(discard?.entity === 'occasion' ? 'cascade.titleOccasion' : 'cascade.titlePerson')}
        description={t(
          countedSyncKey('cascade.body', plan?.kind === 'cascade' ? plan.n : 0, language),
          { n: formatNumber(plan?.kind === 'cascade' ? plan.n : 0, language) },
        )}
        cancelLabel={t('cascade.cancel')}
        confirmLabel={t('cascade.confirm')}
        onCancel={() => setDiscard(null)}
        onConfirm={confirmDiscard}
      />
      <Dialog
        visible={plan?.kind === 'refused' || plan?.kind === 'changed'}
        title={t('issues.title')}
        description={
          plan?.kind === 'refused'
            ? t(countedSyncKey('cascade.refused', plan.n, language), {
                n: formatNumber(plan.n, language),
              })
            : t('cascade.changed')
        }
        cancelLabel={t('status.close')}
        onCancel={() => setDiscard(null)}
      />
      <Dialog
        visible={savedConfirm !== null}
        title={t('issues.useSavedTitle')}
        description={`${t('issues.useSavedBody')}\n${savedValues}`}
        cancelLabel={t('issues.cancel')}
        confirmLabel={t('issues.useSaved')}
        onCancel={() => setSavedConfirm(null)}
        onConfirm={() => {
          if (savedConfirm) act('useSaved', savedConfirm.issue.entityId);
          setSavedConfirm(null);
        }}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  content: {
    gap: spacing.space3,
    padding: spacing.space4,
  },
  loading: {
    paddingVertical: spacing.space8,
  },
  card: {
    gap: spacing.space2,
    padding: spacing.space4,
    borderRadius: radius.lg,
    borderWidth: hairlineWidth,
  },
  name: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  fields: {
    borderTopWidth: hairlineWidth,
    paddingTop: spacing.space2,
    gap: spacing.space1,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: spacing.space2,
    paddingStart: spacing.space2,
  },
  // Changed field: `warning` start border (DESIGN.md §43).
  changed: {
    borderStartWidth: 2,
  },
  fieldLabel: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  columnHead: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  fieldValue: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
  strong: {
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.space2,
    marginTop: spacing.space1,
  },
  action: {
    flexGrow: 1,
  },
}));
