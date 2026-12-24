import { useQuery } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppFlatList } from '@/components/AppFlatList';
import { AppHeader } from '@/components/AppHeader';
import { AppScrollView } from '@/components/AppScrollView';
import { Button } from '@/components/Button';
import { FormGroup } from '@/components/FormGroup';
import { GroupedRow } from '@/components/GroupedRow';
import { SettingsRow } from '@/components/SettingsRow';
import { StateView } from '@/components/StateView';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { personsListQueryOptions } from '@/features/persons/usePersons';
import { ColumnsStep } from '@/features/sheetImport/ColumnsStep';
import { hasUnreadableLetters, parseCsv } from '@/features/sheetImport/csv';
import { EditItemSheet } from '@/features/sheetImport/EditItemSheet';
import {
  buildReview,
  columnsReady,
  detectColumns,
  type DuplicateMode,
  existingPeople,
  type ImportColumn,
  leftOutByName,
  type ReviewData,
  type SheetTable,
  summarize,
  toTable,
} from '@/features/sheetImport/plan';
import { ReviewHeader, type ReviewFilter, ReviewRow } from '@/features/sheetImport/ReviewStep';
import { sheetImportErrorKey, useImportSheet } from '@/features/sheetImport/useSheetImport';
import { useTapLock } from '@/hooks/useTapLock';
import { countForm } from '@/lib/countForm';
import { todayIso } from '@/lib/dates';

/** Thousands of rows fit; a bigger file is not a list of gifts, and would freeze the screen. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const CSV_TYPES = [
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
  'text/plain',
  'text/tab-separated-values',
  'application/vnd.ms-excel',
];

type Step = 'pick' | 'columns' | 'review' | 'done';

const signature = (columns: readonly ImportColumn[]) =>
  JSON.stringify(columns.map((c) => [c.index, c.target, c.customName]));

/**
 * Settings → Import from a sheet (owner spec, 2026-12-14): 1 pick a CSV, 2 match its columns,
 * 3 review the rows (uncheck, filter, edit in 4, a bottom sheet), then إضافة saves everything in
 * one transaction and shows what was added, skipped and failed. Nothing is written before إضافة.
 */
export default function SheetImportScreen() {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const persons = useQuery(personsListQueryOptions);
  const save = useImportSheet();
  const lock = useTapLock();

  const [step, setStep] = useState<Step>('pick');
  const [file, setFile] = useState<{ name: string; table: SheetTable } | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [columns, setColumns] = useState<ImportColumn[]>([]);
  const [dragging, setDragging] = useState(false);
  const [review, setReview] = useState<ReviewData | null>(null);
  const [reviewFor, setReviewFor] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('skip');
  const [editing, setEditing] = useState<string | null>(null);
  const [result, setResult] = useState<{
    added: number;
    people: number;
    skipped: number;
    failed: number;
  } | null>(null);

  const existing = useMemo(() => existingPeople(persons.data ?? []), [persons.data]);
  const summary = useMemo(
    () => (review ? summarize(review, existing, duplicateMode) : null),
    [review, existing, duplicateMode],
  );

  const back = () => {
    if (save.isPending) return true;
    if (step === 'columns') setStep('pick');
    else if (step === 'review') setStep('columns');
    else router.back();
    return true;
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  });

  const reset = () => {
    setFile(null);
    setColumns([]);
    setReview(null);
    setReviewFor(null);
    setFilter('all');
    setDuplicateMode('skip');
    setResult(null);
    setReadError(null);
    save.reset();
    setStep('pick');
  };

  const pick = async () => {
    setReadError(null);
    try {
      const picked = await File.pickFileAsync({ mimeTypes: CSV_TYPES });
      if (picked.canceled) return;
      if (picked.result.size > MAX_FILE_BYTES) {
        setReadError(t('settings:sheetImport.tooBig'));
        return;
      }
      const text = await picked.result.text();
      if (hasUnreadableLetters(text)) {
        setReadError(t('settings:sheetImport.badLetters'));
        return;
      }
      const table = toTable(parseCsv(text));
      if (!table) {
        setReadError(t('settings:sheetImport.empty'));
        return;
      }
      if (table.rows.length === 0) {
        setReadError(t('settings:sheetImport.noRows'));
        return;
      }
      setFile({ name: picked.result.name, table });
      setColumns(detectColumns(table));
      setReview(null);
      setReviewFor(null);
    } catch {
      setReadError(t('settings:sheetImport.readFailed'));
    }
  };

  const toReview = () => {
    if (!file) return;
    // Edits stay when the columns come back unchanged; new meanings rebuild the rows.
    const sig = signature(columns);
    if (sig !== reviewFor) {
      setReview(buildReview(file.table, columns, todayIso()));
      setReviewFor(sig);
      setFilter('all');
    }
    save.reset();
    lock.release();
    setStep('review');
  };

  const add = () => {
    if (!summary) return;
    const counts = { skipped: summary.skipped, failed: summary.flagged };
    lock.run(() =>
      save.mutate(
        { items: summary.toAdd, addTo: duplicateMode === 'add' ? existing : undefined },
        {
          onSuccess: (saved) => {
            setResult({ added: saved.transactions, people: saved.persons, ...counts });
            setStep('done');
          },
          onError: lock.release,
        },
      ),
    );
  };

  const updateItem = (
    id: string,
    patch: (item: ReviewData['items'][number]) => ReviewData['items'][number],
  ) =>
    setReview((r) => (r ? { ...r, items: r.items.map((i) => (i.id === id ? patch(i) : i)) } : r));

  const footerStyle = [styles.actions, { paddingBottom: insets.bottom + spacing.space6 }];
  const stepNumber = step === 'pick' ? 1 : step === 'columns' ? 2 : 3;
  const title =
    step === 'pick'
      ? t('settings:sheetImport.pick.title')
      : step === 'columns'
        ? t('settings:sheetImport.columns.title')
        : step === 'review'
          ? t('settings:sheetImport.review.title')
          : t('settings:sheetImport.done.title');

  const items = review?.items ?? [];
  const shown = filter === 'all' ? items : items.filter((i) => i.direction === filter);
  const editingItem = items.find((i) => i.id === editing) ?? null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="detail"
        title={title}
        subtitle={step === 'done' ? undefined : t('settings:sheetImport.step', { n: stepNumber })}
        onBack={back}
        backAccessibilityLabel={t('settings:sheetImport.back')}
      />

      {step === 'pick' ? (
        <View style={styles.content}>
          <AppScrollView contentContainerStyle={styles.body}>
            <Text style={[styles.text, { color: colors.textSecondary }]}>
              {t('settings:sheetImport.pick.intro')}
            </Text>
            <Text style={[styles.text, { color: colors.textMuted }]}>
              {t('settings:sheetImport.pick.hint')}
            </Text>
            {file ? (
              <FormGroup>
                <SettingsRow
                  icon="notebook"
                  label={file.name}
                  value={t(`settings:sheetImport.pick.rows.${countForm(file.table.rows.length)}`, {
                    n: file.table.rows.length,
                  })}
                />
              </FormGroup>
            ) : null}
            {readError ? (
              <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
                {readError}
              </Text>
            ) : null}
          </AppScrollView>
          <View style={footerStyle}>
            {file ? (
              <Button
                label={t('settings:sheetImport.pick.next')}
                onPress={() => setStep('columns')}
              />
            ) : null}
            <Button
              label={t(
                file ? 'settings:sheetImport.pick.another' : 'settings:sheetImport.pick.button',
              )}
              variant={file ? 'secondary' : 'primary'}
              onPress={() => void pick()}
            />
          </View>
        </View>
      ) : null}

      {step === 'columns' ? (
        <View style={styles.content}>
          <AppScrollView scrollEnabled={!dragging}>
            <ColumnsStep columns={columns} onChange={setColumns} onDragging={setDragging} />
          </AppScrollView>
          <View style={footerStyle}>
            {columnsReady(columns) ? null : (
              <Text style={[styles.text, { color: colors.textSecondary }]}>
                {t('settings:sheetImport.columns.needed')}
              </Text>
            )}
            <Button
              label={t('settings:sheetImport.columns.next')}
              disabled={!columnsReady(columns)}
              onPress={toReview}
            />
          </View>
        </View>
      ) : null}

      {step === 'review' && summary ? (
        <View style={styles.content}>
          <AppFlatList
            data={shown}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <ReviewHeader
                summary={summary}
                filter={filter}
                onFilter={setFilter}
                duplicateMode={duplicateMode}
                onDuplicateMode={setDuplicateMode}
                onColumns={() => setStep('columns')}
              />
            }
            ListEmptyComponent={
              <StateView icon="bill" title={t('settings:sheetImport.review.empty')} />
            }
            renderItem={({ item, index }) => (
              <GroupedRow first={index === 0} last={index === shown.length - 1}>
                <ReviewRow
                  item={item}
                  willSkip={leftOutByName(item.name, existing, duplicateMode)}
                  onToggle={() => updateItem(item.id, (i) => ({ ...i, included: !i.included }))}
                  onEdit={() => setEditing(item.id)}
                />
              </GroupedRow>
            )}
          />
          <View style={footerStyle}>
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
            {summary.toAdd.length === 0 && items.length > 0 ? (
              <Text style={[styles.text, { color: colors.textSecondary }]}>
                {t('settings:sheetImport.review.nothing')}
              </Text>
            ) : null}
            <Button
              label={t('settings:sheetImport.review.add')}
              disabled={summary.toAdd.length === 0 || !persons.isSuccess || save.isPending}
              loading={save.isPending}
              onPress={add}
            />
          </View>
          <EditItemSheet
            item={editingItem}
            onClose={() => setEditing(null)}
            onSave={(updated) => {
              updateItem(updated.id, () => updated);
              setEditing(null);
            }}
          />
        </View>
      ) : null}

      {step === 'done' && result ? (
        <View style={styles.content}>
          <AppScrollView contentContainerStyle={styles.body}>
            <View style={styles.summary}>
              <Text style={[styles.strong, { color: colors.success }]}>
                {t('settings:sheetImport.done.added', { n: result.added })}
              </Text>
              <Text style={[styles.text, { color: colors.textSecondary }]}>
                {t('settings:sheetImport.done.people', { n: result.people })}
              </Text>
              <Text style={[styles.strong, { color: colors.textPrimary }]}>
                {t('settings:sheetImport.done.skipped', { n: result.skipped })}
              </Text>
              <Text
                style={[
                  styles.strong,
                  { color: result.failed > 0 ? colors.error : colors.textPrimary },
                ]}
              >
                {t('settings:sheetImport.done.failed', { n: result.failed })}
              </Text>
              {result.failed > 0 ? (
                <Text style={[styles.caption, { color: colors.textSecondary }]}>
                  {t('settings:sheetImport.done.failedHint')}
                </Text>
              ) : null}
            </View>
          </AppScrollView>
          <View style={footerStyle}>
            <Button label={t('settings:sheetImport.done.finish')} onPress={() => router.back()} />
            <Button
              label={t('settings:sheetImport.done.again')}
              variant="secondary"
              onPress={reset}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  content: { flex: 1 },
  // The side margin is the list's: `GroupedRow` reaches into it for the card's shadow.
  list: { flexGrow: 1, paddingHorizontal: spacing.space4, paddingBottom: spacing.space4 },
  body: { padding: spacing.space4, gap: spacing.space4 },
  summary: { gap: spacing.space2, alignItems: 'flex-start' },
  actions: { paddingHorizontal: spacing.space6, paddingTop: spacing.space3, gap: spacing.space3 },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption, textAlign: 'auto' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'auto' },
}));
