import { useQuery } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppFlatList } from '@/design-system/AppFlatList';
import { AppHeader } from '@/design-system/AppHeader';
import { Badge } from '@/design-system/Badge';
import { Button } from '@/design-system/Button';
import { CardSheet } from '@/design-system/CardSheet';
import { DatePickerSheet } from '@/design-system/DatePickerSheet';
import { Dialog } from '@/design-system/Dialog';
import { FormGroup } from '@/design-system/FormGroup';
import { GroupedRow } from '@/design-system/GroupedRow';
import { OptionList } from '@/design-system/OptionList';
import { SettingsRow } from '@/design-system/SettingsRow';
import { hideToasts, Toast, ToastOverlay } from '@/design-system/Toast';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { personsListQueryOptions } from '@/features/persons/usePersons';
import { parseCsv } from '@/features/sheetImport/csv';
import {
  buildPlan,
  type ColumnMapping,
  guessMapping,
  IMPORT_FIELDS,
  type ImportField,
  mappingIsComplete,
  type PlannedRow,
  type SheetTable,
  toTable,
} from '@/features/sheetImport/plan';
import { sheetImportErrorKey, useImportSheet } from '@/features/sheetImport/useSheetImport';
import { formatCalendarDate, todayIso } from '@/lib/dates';
import { formatAmount } from '@/lib/money';
import { useTimedFlag } from '@/lib/useTimedFlag';

const CSV_TYPES = [
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
  'text/plain',
  'text/tab-separated-values',
  'application/vnd.ms-excel',
];
const NONE = 'none';

/**
 * Settings → Import from a sheet: pick a CSV saved from Google Sheets, check the preview (columns,
 * people, amounts, problems, totals), choose the date, then save everything in one go. Nothing is
 * written before the confirmation. Default headers: الاسم، دفعت، استلمت، ملاحظات; anything else
 * is asked for in the columns group.
 */
export default function SheetImportScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const persons = useQuery(personsListQueryOptions);
  const save = useImportSheet();
  const [doneVisible, showDone] = useTimedFlag();

  const [file, setFile] = useState<{ name: string; table: SheetTable } | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso());
  const [sheet, setSheet] = useState<ImportField | 'date' | null>(null);
  const [confirming, setConfirming] = useState(false);

  const plan = useMemo(() => {
    if (!file || !mapping || !mappingIsComplete(mapping) || !persons.data) return null;
    return buildPlan(
      file.table,
      mapping,
      persons.data.map((p) => ({ id: p.id, name: p.name, notes: p.notes })),
    );
  }, [file, mapping, persons.data]);

  const language = i18n.language === 'en' ? 'en' : 'ar';
  const money = (minor: number | bigint) => formatAmount(minor, language);

  const pick = async () => {
    setReadError(null);
    save.reset();
    try {
      const picked = await File.pickFileAsync({ mimeTypes: CSV_TYPES });
      if (picked.canceled) return;
      const table = toTable(parseCsv(await picked.result.text()));
      if (!table) {
        setReadError(t('settings:sheetImport.empty'));
        return;
      }
      setFile({ name: picked.result.name, table });
      setMapping(guessMapping(table.headers));
    } catch {
      setReadError(t('settings:sheetImport.readFailed'));
    }
  };

  const columnLabel = (index: number | null) =>
    index === null
      ? t('settings:sheetImport.noColumn')
      : file?.table.headers[index] || `${index + 1}`;

  const rowCaption = (row: PlannedRow) =>
    [
      row.paidMinor > 0
        ? t('settings:sheetImport.summary.paid', { amount: money(row.paidMinor) })
        : null,
      row.receivedMinor > 0
        ? t('settings:sheetImport.summary.received', { amount: money(row.receivedMinor) })
        : null,
    ]
      .filter(Boolean)
      .join('  ·  ');

  const header = file ? (
    <View style={styles.body}>
      <Text style={[styles.strong, { color: colors.textPrimary }]}>{file.name}</Text>
      <View>
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
          {t('settings:sheetImport.columns')}
        </Text>
        <FormGroup>
          {IMPORT_FIELDS.map((field) => (
            <SettingsRow
              key={field}
              icon={field === 'name' ? 'user' : field === 'notes' ? 'note' : 'wallet'}
              label={t(`settings:sheetImport.fields.${field}`)}
              value={columnLabel(mapping?.[field] ?? null)}
              onPress={() => {
                Keyboard.dismiss();
                setSheet(field);
              }}
            />
          ))}
        </FormGroup>
      </View>
      {mapping && !mappingIsComplete(mapping) ? (
        <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
          {t('settings:sheetImport.mappingNeeded')}
        </Text>
      ) : null}
      {plan ? (
        <>
          <FormGroup>
            {[
              <SettingsRow
                key="date"
                icon="calendar"
                label={t('settings:sheetImport.date')}
                value={formatCalendarDate(date, i18n.language)}
                onPress={() => setSheet('date')}
              />,
            ]}
          </FormGroup>
          <View style={styles.summary}>
            <Text style={[styles.text, { color: colors.textPrimary }]}>
              {t('settings:sheetImport.summary.new', { n: plan.newPersons })}
            </Text>
            <Text style={[styles.text, { color: colors.textPrimary }]}>
              {t('settings:sheetImport.summary.existing', { n: plan.existingPersons })}
            </Text>
            <Text style={[styles.text, { color: colors.textPrimary }]}>
              {t('settings:sheetImport.summary.transactions', { n: plan.transactions })}
            </Text>
            <Text style={[styles.text, { color: colors.paid }]}>
              {t('settings:sheetImport.summary.paid', { amount: money(plan.paidMinor) })}
            </Text>
            <Text style={[styles.text, { color: colors.received }]}>
              {t('settings:sheetImport.summary.received', { amount: money(plan.receivedMinor) })}
            </Text>
            {plan.totals !== 'none' ? (
              <Text
                style={[
                  styles.text,
                  { color: plan.totals === 'match' ? colors.textSecondary : colors.warning },
                ]}
              >
                {t(
                  plan.totals === 'match'
                    ? 'settings:sheetImport.totalsMatch'
                    : 'settings:sheetImport.totalsMismatch',
                )}
              </Text>
            ) : null}
            {plan.issues > 0 ? (
              <Text style={[styles.text, { color: colors.error }]}>
                {t('settings:sheetImport.issuesCount', { n: plan.issues })}
              </Text>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  ) : (
    <View style={styles.body}>
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        {t('settings:sheetImport.intro')}
      </Text>
      <Text style={[styles.text, { color: colors.textMuted }]}>
        {t('settings:sheetImport.columnsHint')}
      </Text>
    </View>
  );

  const rows = plan?.rows ?? [];
  const canSave = Boolean(plan && plan.issues < plan.rows.length && plan.rows.length > 0);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="detail"
        title={t('settings:sheetImport.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('settings:sheetImport.back')}
      />
      <View style={styles.content}>
        <AppFlatList
          data={rows}
          keyExtractor={(row) => String(row.line)}
          onScrollBeginDrag={hideToasts}
          ListHeaderComponent={header}
          contentContainerStyle={styles.list}
          renderItem={({ item, index }) => (
            <GroupedRow first={index === 0} last={index === rows.length - 1}>
              <View style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={[styles.strong, { color: colors.textPrimary }]} numberOfLines={1}>
                    {item.name || t('settings:sheetImport.line', { n: item.line })}
                  </Text>
                  {item.issue ? (
                    <Text style={[styles.caption, { color: colors.error }]}>
                      {t(`settings:sheetImport.issues.${item.issue}`)}
                    </Text>
                  ) : (
                    <>
                      {rowCaption(item) ? (
                        <Text style={[styles.caption, { color: colors.textSecondary }]}>
                          {rowCaption(item)}
                        </Text>
                      ) : null}
                      {item.netMismatch ? (
                        <Text style={[styles.caption, { color: colors.warning }]}>
                          {t('settings:sheetImport.netMismatch')}
                        </Text>
                      ) : null}
                    </>
                  )}
                </View>
                {item.issue ? null : (
                  <Badge
                    tone={item.target.kind === 'new' ? 'info' : 'neutral'}
                    label={t(
                      item.target.kind === 'new'
                        ? 'settings:sheetImport.badge.new'
                        : 'settings:sheetImport.badge.existing',
                    )}
                  />
                )}
              </View>
            </GroupedRow>
          )}
        />

        <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.space6 }]}>
          {readError ? (
            <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
              {readError}
            </Text>
          ) : null}
          {persons.isError ? (
            <>
              <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
                {t('settings:sheetImport.peopleFailed')}
              </Text>
              <Button
                label={t('settings:sheetImport.retry')}
                variant="secondary"
                loading={persons.isFetching}
                onPress={() => void persons.refetch()}
              />
            </>
          ) : null}
          {save.error ? (
            <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
              {t(sheetImportErrorKey(save.error))}
            </Text>
          ) : null}
          {plan && !canSave ? (
            <Text style={[styles.text, { color: colors.textSecondary }]}>
              {t('settings:sheetImport.nothing')}
            </Text>
          ) : null}
          {file ? (
            <Button
              label={t('settings:sheetImport.import')}
              disabled={!canSave || save.isPending}
              loading={save.isPending}
              onPress={() => setConfirming(true)}
            />
          ) : null}
          <Button
            label={t(file ? 'settings:sheetImport.pickAnother' : 'settings:sheetImport.pick')}
            variant={file ? 'secondary' : 'primary'}
            disabled={save.isPending}
            onPress={() => void pick()}
          />
        </View>

        <ToastOverlay>
          <Toast visible={doneVisible} message={t('settings:sheetImport.done')} />
        </ToastOverlay>
      </View>

      {IMPORT_FIELDS.map((field) => (
        <CardSheet
          key={field}
          visible={sheet === field}
          title={t(`settings:sheetImport.fields.${field}`)}
          icon={field === 'name' ? 'user' : field === 'notes' ? 'note' : 'wallet'}
          closeAccessibilityLabel={t('settings:sheetImport.close')}
          onClose={() => setSheet(null)}
        >
          <OptionList
            options={[
              ...(field === 'name'
                ? []
                : [{ value: NONE, label: t('settings:sheetImport.noColumn') }]),
              ...(file?.table.headers ?? []).map((header, index) => ({
                value: String(index),
                label: header || `${index + 1}`,
              })),
            ]}
            selected={mapping?.[field] == null ? NONE : String(mapping[field])}
            onSelect={(value) => {
              setSheet(null);
              if (!mapping) return;
              const index = value === NONE ? null : Number(value);
              // One column feeds one field: a column picked here leaves the field that had it.
              const next = { ...mapping };
              for (const f of IMPORT_FIELDS)
                if (index !== null && next[f] === index) next[f] = null;
              next[field] = index;
              setMapping(next);
            }}
          />
        </CardSheet>
      ))}

      <DatePickerSheet
        visible={sheet === 'date'}
        title={t('settings:sheetImport.date')}
        closeAccessibilityLabel={t('settings:sheetImport.close')}
        onClose={() => setSheet(null)}
        selected={date}
        onSelect={(iso) => {
          setDate(iso);
          setSheet(null);
        }}
        clearLabel={t('occasions:date.today')}
        onClear={() => {
          setDate(todayIso());
          setSheet(null);
        }}
        navigationLabels={{
          prevMonth: t('occasions:date.prevMonth'),
          nextMonth: t('occasions:date.nextMonth'),
          prevYear: t('occasions:date.prevYear'),
          nextYear: t('occasions:date.nextYear'),
        }}
        todayLabel={t('occasions:date.today')}
      />

      <Dialog
        visible={confirming && plan !== null}
        title={t('settings:sheetImport.confirmTitle')}
        description={
          plan
            ? [
                t('settings:sheetImport.confirmBody', {
                  persons: plan.newPersons,
                  transactions: plan.transactions,
                  date: formatCalendarDate(date, i18n.language),
                }),
                plan.issues > 0
                  ? t('settings:sheetImport.confirmSkipped', { n: plan.issues })
                  : null,
              ]
                .filter(Boolean)
                .join(' ')
            : undefined
        }
        cancelLabel={t('settings:sheetImport.cancel')}
        confirmLabel={t('settings:sheetImport.confirm')}
        confirmVariant="primary"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          if (!plan) return;
          save.mutate(
            { plan, date },
            {
              onSuccess: () => {
                setFile(null);
                setMapping(null);
                setDate(todayIso());
                showDone();
              },
            },
          );
        }}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  content: { flex: 1 },
  list: { flexGrow: 1, paddingBottom: spacing.space4 },
  body: { padding: spacing.space4, gap: spacing.space4 },
  summary: { gap: spacing.space1, alignItems: 'flex-start' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  // Stretched text, start-aligned under the root direction (bug-007 / bug-035).
  rowText: { flex: 1, gap: spacing.space1 },
  actions: { paddingHorizontal: spacing.space6, paddingTop: spacing.space3, gap: spacing.space3 },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: '500',
    marginBottom: spacing.space2,
    paddingHorizontal: spacing.space2,
    textAlign: 'auto',
  },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption, textAlign: 'auto' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'auto' },
}));
