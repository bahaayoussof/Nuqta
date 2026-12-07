import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { EmptyState } from '@/design-system/EmptyState';
import {
  fontFamily,
  hairlineWidth,
  radius,
  spacing,
  typography,
  useColors,
} from '@/design-system/tokens';
import {
  reRead,
  type SyncIssue,
  type SyncIssueAction,
  syncIssueErrorKey,
  syncIssueView,
  useSyncIssues,
} from '@/features/sync/useSyncIssues';
import { formatCalendarDate } from '@/lib/dates';
import type { Entity, ServerRow } from '@/services/local/accountStore';

const FIELDS: Record<Entity, string[]> = {
  person: ['name', 'phone', 'relationship', 'notes'],
  occasion: ['title', 'type', 'occasion_date', 'notes'],
  // 005: transaction changes are held (FR-018h), so none is ever blocked; fields + copy come in 006.
  transaction: [],
};

type Values = Record<string, unknown>;

/**
 * Needs Attention (T044, contracts/ui-states.md, DESIGN.md §43 Sync state): one card per blocked
 * record with its reason and actions. Discard and Use saved version always confirm in the shared
 * Dialog; Keep mine / Use saved re-read the server first — offline or missing → inline error under
 * that card, nothing changes. Local data stays as it is in every failure (ADR-026).
 */
export default function SyncIssuesScreen() {
  const { t, i18n } = useTranslation('sync');
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { issues, serverRows, loading, run, running, errorKey, errorEntityId, store } =
    useSyncIssues();
  const [discardId, setDiscardId] = useState<string | null>(null);
  const [savedConfirm, setSavedConfirm] = useState<{ issue: SyncIssue; row: ServerRow } | null>(
    null,
  );
  const [peek, setPeek] = useState<{ id: string; error: string | null } | null>(null);

  const act = (action: SyncIssueAction, entityId: string) => {
    setPeek(null);
    run({ action, entityId });
  };

  const display = (field: string, value: unknown) => {
    if (value === null || value === undefined || value === '') return t('issues.emptyValue');
    if (field === 'type') return t(`occasions:types.${String(value)}`);
    if (field === 'occasion_date') return formatCalendarDate(String(value), i18n.language);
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
      setPeek({ id: issue.entityId, error: syncIssueErrorKey(e) ?? 'sync:errors.needsConnection' });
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
                  {display(field, issue.record[field])}
                </Text>
              ) : null}
              {mode !== 'mine' ? (
                <Text style={[styles.fieldValue, { color: colors.textPrimary }]}>
                  {display(field, before[field])}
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
    const name = String(issue.record.name ?? issue.record.title ?? '');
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
        discard: () => setDiscardId(issue.entityId),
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
            disabled={running || peek?.id === issue.entityId}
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
  else if (issues.length === 0) body = <EmptyState title={t('issues.empty')} />;
  else body = issues.map(card);

  const savedValues = savedConfirm
    ? FIELDS[savedConfirm.issue.entity]
        .map((f) => `${t(`field.${f}`)}: ${display(f, savedConfirm.row[f])}`)
        .join('\n')
    : '';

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
        visible={discardId !== null}
        title={t('discard.title')}
        description={t('discard.body')}
        cancelLabel={t('issues.cancel')}
        confirmLabel={t('discard.confirm')}
        onCancel={() => setDiscardId(null)}
        onConfirm={() => {
          if (discardId) act('discard', discardId);
          setDiscardId(null);
        }}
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

const styles = StyleSheet.create({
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
    fontFamily,
    fontSize: typography.bodyStrong.fontSize,
    fontWeight: typography.bodyStrong.fontWeight,
    lineHeight: typography.bodyStrong.lineHeight,
  },
  caption: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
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
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  columnHead: {
    flex: 1,
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  fieldValue: {
    flex: 1,
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  strong: {
    fontWeight: typography.bodyStrong.fontWeight,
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
});
