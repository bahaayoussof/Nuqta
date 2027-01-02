import { useQuery } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Keyboard, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppFlatList } from '@/components/AppFlatList';
import { AppHeader, HeaderIconAction } from '@/components/AppHeader';
import { AppScrollView } from '@/components/AppScrollView';
import { Button } from '@/components/Button';
import { DiscardSheet } from '@/components/DiscardSheet';
import { FilterPill, FilterSheet } from '@/components/FilterSheet';
import { FormGroup } from '@/components/FormGroup';
import { GroupedRow } from '@/components/GroupedRow';
import { SettingsRow } from '@/components/SettingsRow';
import { StateView } from '@/components/StateView';
import { withSystemScreen } from '@/lib/systemScreen';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { personsListQueryOptions } from '@/features/persons/usePersons';
import { ChooseOccasionsSheet } from '@/features/sheetImport/ChooseOccasionsSheet';
import { ChooseTabsSheet } from '@/features/sheetImport/ChooseTabsSheet';
import { ColumnsStep } from '@/features/sheetImport/ColumnsStep';
import { hasUnreadableLetters, parseCsv } from '@/features/sheetImport/csv';
import { EditItemSheet } from '@/features/sheetImport/EditItemSheet';
import {
  chooseOccasions,
  matchOccasions,
  neededOccasions,
  type OccasionChoices,
  type OccasionIndex,
  onlyOccasionsOf,
  pickedItems,
} from '@/features/sheetImport/occasions';
import {
  droppedByRow,
  firstTicks,
  groupTabs,
  onlyTab,
  reviewTabs,
  settledPeople,
  type SheetTab,
  type TabGroup,
} from '@/features/sheetImport/tabs';
import {
  type FileOccasions,
  type PeopleDetails,
  withEditedNames,
} from '@/features/sheetImport/workbookTables';
import { looksLikeXlsx } from '@/features/sheetImport/xlsxSniff';
import {
  columnsReady,
  type DuplicateMode,
  existingPeople,
  type ImportItem,
  type ImportResultRow,
  resultRows,
  type ReviewContext,
  type ReviewData,
  reviewEntries,
  type ReviewEntry,
  summarize,
  toTable,
} from '@/features/sheetImport/plan';
import {
  GroupHeading,
  type ReviewFilter,
  ReviewFooter,
  ReviewRow,
} from '@/features/sheetImport/ReviewStep';
import { SummaryStep } from '@/features/sheetImport/SummaryStep';
import {
  importOccasionsQueryOptions,
  recordedQueryOptions,
  sheetImportErrorKey,
  useImportSheet,
} from '@/features/sheetImport/useSheetImport';
import { useTapLock } from '@/hooks/useTapLock';
import { countForm } from '@/lib/countForm';
import { displayFileName, readableFileName } from '@/features/sheetExport/exportFolder';
import { isolate } from '@/lib/bidi';
import { todayIso } from '@/lib/dates';

/** Thousands of rows fit; a bigger file is not a list of gifts, and would freeze the screen. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const SHEET_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
  'text/plain',
  'text/tab-separated-values',
  'application/vnd.ms-excel',
];

type Step = 'pick' | 'columns' | 'review' | 'done';

const NO_TABS: readonly SheetTab[] = [];
const NO_TICKS: ReadonlySet<number> = new Set();
const NO_ITEMS: readonly ImportItem[] = [];
const NOTHING_RECORDED: ReadonlySet<string> = new Set();
const NO_OCCASIONS: OccasionIndex = { entries: [], byLine: new Map(), unmatched: new Map() };
const NO_CHOICES: OccasionChoices = new Map();

/** A second press this soon after one that only cleared the filter is the same double tap. */
const DOUBLE_TAP_MS = 500;

const FILTERS: readonly ReviewFilter[] = ['all', 'PAID', 'RECEIVED'];

const signature = (groups: readonly TabGroup[]) =>
  JSON.stringify(
    groups.map((g) => [
      g.tabs.map((tab) => tab.id),
      g.columns.map((c) => [c.index, c.target, c.customName]),
    ]),
  );

/**
 * Settings → Import from a sheet (owner spec, 2026-12-14): 1 pick a CSV or Excel file, 2 match its columns,
 * 3 review the rows in groups (uncheck, filter, edit in 4, a bottom sheet), then إضافة saves
 * everything in one transaction and shows what was added, skipped and failed. Nothing is written
 * before إضافة. A file with several tabs asks which to bring, on a sheet after 1 (spec 019).
 * A file with Nuqta's Occasions tab asks which of them to bring, on a sheet after the columns.
 */
export default function SheetImportScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const persons = useQuery(personsListQueryOptions);
  const recorded = useQuery(recordedQueryOptions);
  const appOccasions = useQuery(importOccasionsQueryOptions);
  const save = useImportSheet();
  const lock = useTapLock();

  const [step, setStep] = useState<Step>('pick');
  const [file, setFile] = useState<{
    name: string;
    tabs: SheetTab[];
    people: PeopleDetails | null;
    occasions: FileOccasions | null;
    ownTab: number | null;
  } | null>(null);
  /** The ticked tabs, by id, and their columns once the user goes on. */
  const [ticks, setTicks] = useState<ReadonlySet<number>>(NO_TICKS);
  const [choosingTabs, setChoosingTabs] = useState(false);
  const [groups, setGroups] = useState<TabGroup[]>([]);
  const [allChoices, setChoices] = useState<OccasionChoices>(NO_CHOICES);
  const [choosing, setChoosing] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [review, setReview] = useState<ReviewData | null>(null);
  const [reviewFor, setReviewFor] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [filtering, setFiltering] = useState(false);
  const filterLabels: Record<ReviewFilter, string> = {
    all: t('settings:sheetImport.review.all'),
    PAID: t('settings:sheetImport.review.paid'),
    RECEIVED: t('settings:sheetImport.review.received'),
  };
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('add');
  const [editing, setEditing] = useState<string | null>(null);
  /** A row was edited, and the review still holds it. */
  const [edited, setEdited] = useState(false);
  /** What waits for the user to agree to lose those edits. */
  const [leaving, setLeaving] = useState<'close' | 'pick' | null>(null);
  const [result, setResult] = useState<{ rows: ImportResultRow[]; notes: string[] } | null>(null);

  const existing = useMemo(() => existingPeople(persons.data ?? []), [persons.data]);
  const context = useMemo<ReviewContext>(
    () => ({ existing, recorded: recorded.data ?? NOTHING_RECORDED, mode: duplicateMode }),
    [existing, recorded.data, duplicateMode],
  );
  const fileOccasions = file?.occasions;
  /** Nuqta's own transactions are left out, and the file's people and occasions with them. */
  const ownLeftOut = typeof file?.ownTab === 'number' && !ticks.has(file.ownTab);
  const occasions = useMemo(() => {
    if (!fileOccasions) return NO_OCCASIONS;
    const index = matchOccasions(fileOccasions, appOccasions.data ?? []);
    const rows = groups.flatMap((g) => g.tabs.flatMap((tab) => tab.table.rows));
    return ownLeftOut ? onlyOccasionsOf(index, rows) : index;
  }, [fileOccasions, appOccasions.data, ownLeftOut, groups]);
  // With none to ask about, what was ticked for other tabs doesn't count.
  const choices = occasions.entries.length > 0 ? allChoices : NO_CHOICES;
  const transactions = useMemo(
    () => review?.items.filter((i) => !i.settled) ?? NO_ITEMS,
    [review?.items],
  );
  const chosen = useMemo(
    () => chooseOccasions(occasions, choices, transactions),
    [occasions, choices, transactions],
  );
  // The review, its totals and what's saved hold only the picked occasions' rows. The people of
  // Nuqta's own file with no transactions come only when the whole file is brought (Zaki, Dec 25).
  const picked = useMemo<ReviewData | null>(() => {
    if (!review) return null;
    const own = pickedItems(occasions, choices, review.items).filter(
      (i) => !(chosen.partial && i.person),
    );
    return own.length === review.items.length ? review : { items: own, totals: null };
  }, [review, occasions, choices, chosen.partial]);
  const summary = useMemo(() => (picked ? summarize(picked, context) : null), [picked, context]);
  const items = picked?.items ?? NO_ITEMS;
  const newOccasions = useMemo(
    () => neededOccasions(occasions, chosen.writes.create, summary?.toAdd ?? NO_ITEMS),
    [occasions, chosen, summary],
  );
  const entries = useMemo(
    () =>
      reviewEntries(
        filter === 'all' ? items : items.filter((i) => !i.settled && i.direction === filter),
        context,
      ),
    [items, filter, context],
  );
  const details = useMemo(
    () => withEditedNames(file?.people ?? null, review?.items ?? NO_ITEMS),
    [file?.people, review?.items],
  );
  const dropped = useMemo(
    () => droppedByRow(entries, details, context),
    [entries, details, context],
  );
  // What the sheet is checked against: without it nothing may be added.
  const known = [persons, recorded, appOccasions];

  const back = () => {
    if (save.isPending) return true;
    if (step === 'columns') setStep('pick');
    else if (step === 'review') setStep('columns');
    else if (step === 'pick' && edited) setLeaving('close');
    else router.back();
    return true;
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  });

  const reset = () => {
    setFile(null);
    setTicks(NO_TICKS);
    setChoosingTabs(false);
    setGroups([]);
    setReview(null);
    setReviewFor(null);
    setEdited(false);
    setFilter('all');
    setDuplicateMode('add');
    setChoices(NO_CHOICES);
    setChoosing(false);
    setResult(null);
    setReadError(null);
    save.reset();
    setStep('pick');
  };

  const pick = async () => {
    setReadError(null);
    try {
      const picked = await withSystemScreen(() => File.pickFileAsync({ mimeTypes: SHEET_TYPES }));
      if (picked.canceled) return;
      if (picked.result.size > MAX_FILE_BYTES) {
        setReadError(t('settings:sheetImport.tooBig'));
        return;
      }
      const bytes = await picked.result.bytes();
      let tabs: SheetTab[];
      let people: PeopleDetails | null = null;
      let readOccasions: FileOccasions | null = null;
      let ownTab: number | null = null;
      if (looksLikeXlsx(bytes)) {
        // An Excel file (Nuqta's own export among them); its reader loads only here.
        /* eslint-disable @typescript-eslint/no-require-imports */
        const { readXlsx } =
          require('@/features/sheetImport/xlsxReader') as typeof import('@/features/sheetImport/xlsxReader');
        const { workbookTables } =
          require('@/features/sheetImport/workbookTables') as typeof import('@/features/sheetImport/workbookTables');
        /* eslint-enable @typescript-eslint/no-require-imports */
        ({ tabs, people, occasions: readOccasions, ownTab } = workbookTables(readXlsx(bytes)));
      } else {
        const text = await picked.result.text();
        if (hasUnreadableLetters(text)) {
          setReadError(t('settings:sheetImport.badLetters'));
          return;
        }
        const table = toTable(parseCsv(text));
        tabs = table ? [onlyTab(table)] : [];
      }
      if (tabs.length === 0) {
        setReadError(t('settings:sheetImport.empty'));
        return;
      }
      // A file of only people or occasions (Nuqta's own, with no transactions yet) still goes on.
      const noRows = tabs.every((tab) => tab.table.rows.length === 0);
      if (noRows && !(people && people.size > 0) && !readOccasions?.list.length) {
        setReadError(t('settings:sheetImport.noRows'));
        return;
      }
      // The phone's file address may only number the file ("document:2247", phone test Dec 25).
      const name =
        readableFileName(picked.result.uri) ??
        (/\.(csv|xlsx|txt)$/i.test(picked.result.name) ? picked.result.name : null) ??
        t('settings:sheetImport.pick.pickedFile');
      setFile({ name, tabs, people, occasions: readOccasions, ownTab });
      setChoices(NO_CHOICES);
      setTicks(firstTicks(tabs));
      setGroups([]);
      setReview(null);
      setReviewFor(null);
      setEdited(false);
    } catch {
      setReadError(t('settings:sheetImport.readFailed'));
    }
  };

  // With several tabs, they are picked first. A tab that was ticked before keeps its columns.
  const afterFile = () => {
    if (!file) return;
    if (file.tabs.length > 1 && !choosingTabs) return setChoosingTabs(true);
    setGroups(
      groupTabs(
        file.tabs.filter((tab) => ticks.has(tab.id)),
        groups,
      ),
    );
    setChoosingTabs(false);
    setStep('columns');
  };

  // Edits stay when the tabs and columns come back unchanged; new ones rebuild the rows.
  const readRows = () => {
    const sig = signature(groups);
    if (!file || sig === reviewFor) return;
    setReview(reviewTabs(groups, todayIso(), ownLeftOut ? null : file.people));
    setReviewFor(sig);
    setEdited(false);
    setFilter('all');
  };

  const toReview = () => {
    readRows();
    save.reset();
    lock.release();
    setChoosing(false);
    setStep('review');
  };

  // With occasions in the file, they are picked first; matching them needs Nuqta's read.
  const afterColumns = () => {
    if (!file) return;
    if (occasions.entries.length === 0) return toReview();
    readRows();
    setChoosing(true);
  };

  const add = () => {
    if (!picked || !summary) return;
    // Every ticked row is added, so the ones the filter hides come back to be seen first (Zaki, Jan 2).
    if (filter !== 'all') {
      return lock.run(() => {
        setFilter('all');
        setTimeout(lock.release, DOUBLE_TAP_MS);
      });
    }
    // Taken now: once saved, the new people are "existing" too, and the same rows would read skipped.
    const rows = resultRows(picked, context);
    const notes = occasionNotes(summary.toAdd);
    lock.run(() =>
      save.mutate(
        {
          items: summary.toAdd,
          addTo: duplicateMode === 'add' ? existing : undefined,
          details: details ?? undefined,
          alone: settledPeople(summary.people, details),
          occasions: { ...chosen.writes, create: newOccasions },
        },
        {
          onSuccess: () => {
            setResult({ rows, notes });
            setStep('done');
          },
          onError: lock.release,
        },
      ),
    );
  };

  // The summary's lines: the occasions made, and what went into the ones already there.
  const occasionNotes = (added: readonly ImportItem[]) => {
    const notes: string[] = [];
    if (newOccasions.length > 0)
      notes.push(
        t(`settings:sheetImport.occasions.created.${countForm(newOccasions.length)}`, {
          n: newOccasions.length,
          name: newOccasions[0].title,
        }),
      );
    const into = added.flatMap((i) => {
      const target = chosen.writes.byLine.get(i.line);
      return target && 'id' in target ? [{ id: target.id, name: chosen.names.get(i.line)! }] : [];
    });
    const had = new Set(into.map((o) => o.id)).size;
    if (had === 1)
      notes.push(
        t(`settings:sheetImport.occasions.added.${countForm(into.length)}`, {
          n: into.length,
          name: into[0].name,
        }),
      );
    else if (had > 1)
      notes.push(t(`settings:sheetImport.occasions.addedMany.${countForm(had)}`, { n: had }));
    return notes;
  };

  const updateItem = useCallback(
    (id: string, patch: Partial<ImportItem>) =>
      setReview((r) =>
        r ? { ...r, items: r.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) } : r,
      ),
    [],
  );
  const onTick = useCallback(
    (id: string, included: boolean) => updateItem(id, { included }),
    [updateItem],
  );
  const renderEntry = useCallback(
    ({ item: entry }: { item: ReviewEntry }) =>
      entry.kind === 'heading' ? (
        <GroupHeading
          group={entry.group}
          count={entry.count}
          mode={duplicateMode}
          onMode={setDuplicateMode}
        />
      ) : (
        <GroupedRow first={entry.first} last={entry.last}>
          <ReviewRow
            item={entry.item}
            // An occasion holds transactions: a person with none isn't under it.
            occasion={entry.item.settled ? undefined : chosen.names.get(entry.item.line)}
            lostOccasion={entry.item.settled ? undefined : occasions.unmatched.get(entry.item.line)}
            dropped={dropped.get(entry.item.id)}
            {...entry.state}
            onTick={onTick}
            onEdit={setEditing}
          />
        </GroupedRow>
      ),
    [duplicateMode, onTick, chosen.names, occasions.unmatched, dropped],
  );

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

  const nothing = !summary?.toAdd.length && !summary?.people.length && newOccasions.length === 0;
  const tabNames = (tabs: readonly SheetTab[]) =>
    tabs.length === 1
      ? t('settings:sheetImport.columns.tab', { name: isolate(tabs[0].name) })
      : t('settings:sheetImport.columns.tabs', {
          names: tabs.map((tab) => isolate(tab.name)).join(i18n.language === 'en' ? ', ' : '، '),
        });
  const unready = groups.find((g) => !columnsReady(g.columns));
  const fileRows = file?.tabs[0].rows ?? 0;
  const editingItem = items.find((i) => i.id === editing) ?? null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="detail"
        title={title}
        subtitle={step === 'done' ? undefined : t('settings:sheetImport.step', { n: stepNumber })}
        trailing={
          step === 'review' ? (
            <HeaderIconAction
              icon="columns"
              accessibilityLabel={t('settings:sheetImport.review.columns')}
              onPress={back}
            />
          ) : undefined
        }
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
                  label={displayFileName(file.name)}
                  accessibilityLabel={file.name}
                  value={
                    file.tabs.length === 1
                      ? t(`settings:sheetImport.pick.rows.${countForm(fileRows)}`, { n: fileRows })
                      : undefined
                  }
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
              // One row, the way on first and a little wider (Zaki, Dec 28).
              <View style={styles.pair}>
                <View style={styles.pairMain}>
                  <Button label={t('settings:sheetImport.pick.next')} onPress={afterFile} />
                </View>
                <View style={styles.pairOther}>
                  <Button
                    label={t('settings:sheetImport.pick.another')}
                    variant="secondary"
                    onPress={() => (edited ? setLeaving('pick') : void pick())}
                  />
                </View>
              </View>
            ) : (
              <Button label={t('settings:sheetImport.pick.button')} onPress={() => void pick()} />
            )}
          </View>
        </View>
      ) : null}

      {step === 'columns' ? (
        <View style={styles.content}>
          <AppScrollView scrollEnabled={!dragging}>
            <ColumnsStep
              groups={groups.map((g) => ({
                key: g.key,
                title: groups.length > 1 ? tabNames(g.tabs) : null,
                columns: g.columns,
              }))}
              onChange={(key, columns) =>
                setGroups((was) => was.map((g) => (g.key === key ? { ...g, columns } : g)))
              }
              onDragging={setDragging}
            />
          </AppScrollView>
          <View style={footerStyle}>
            {unready ? (
              <Text style={[styles.text, { color: colors.textSecondary }]}>
                {groups.length > 1
                  ? t('settings:sheetImport.columns.neededIn', { tab: tabNames(unready.tabs) })
                  : t('settings:sheetImport.columns.needed')}
              </Text>
            ) : null}
            <Button
              label={t('settings:sheetImport.columns.next')}
              disabled={unready !== undefined}
              onPress={afterColumns}
            />
          </View>
        </View>
      ) : null}

      {step === 'review' && summary ? (
        <View style={styles.content}>
          <AppFlatList
            data={entries}
            keyExtractor={(entry) => (entry.kind === 'heading' ? entry.group : entry.item.id)}
            contentContainerStyle={styles.list}
            initialNumToRender={14}
            windowSize={7}
            ListHeaderComponent={
              <View style={styles.filterRow}>
                {filter !== 'all' ? (
                  <FilterPill label={filterLabels[filter]} onClear={() => setFilter('all')} />
                ) : null}
                <View style={styles.filterGap} />
                <Button
                  label={t('common:filter.title')}
                  icon="filter"
                  variant="outline"
                  height={40}
                  fullWidth={false}
                  onPress={() => {
                    Keyboard.dismiss();
                    setFiltering(true);
                  }}
                />
              </View>
            }
            ListEmptyComponent={
              <StateView icon="bill" title={t('settings:sheetImport.review.empty')} />
            }
            renderItem={renderEntry}
          />
          <ReviewFooter summary={summary} bottomInset={insets.bottom}>
            {known.some((q) => q.isError) ? (
              <>
                <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
                  {t('settings:sheetImport.peopleFailed')}
                </Text>
                <Button
                  label={t('settings:sheetImport.retry')}
                  variant="secondary"
                  loading={known.some((q) => q.isFetching)}
                  onPress={() => known.forEach((q) => void (q.isError && q.refetch()))}
                />
              </>
            ) : null}
            {save.error ? (
              <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
                {t(sheetImportErrorKey(save.error))}
              </Text>
            ) : null}
            <Button
              label={t('settings:sheetImport.review.add')}
              disabled={nothing || !known.every((q) => q.isSuccess) || save.isPending}
              loading={save.isPending}
              onPress={add}
            />
          </ReviewFooter>
          <EditItemSheet
            item={editingItem}
            onClose={() => setEditing(null)}
            onSave={(updated) => {
              updateItem(updated.id, updated);
              setEdited(true);
              setEditing(null);
            }}
          />
        </View>
      ) : null}

      {step === 'done' && result ? (
        <SummaryStep
          rows={result.rows}
          notes={result.notes}
          bottomInset={insets.bottom}
          onFinish={() => router.back()}
          onAgain={reset}
        />
      ) : null}

      {summary ? (
        <FilterSheet
          visible={filtering && step === 'review'}
          options={FILTERS.map((value) => ({
            value,
            label: filterLabels[value],
            count: summary.counts[value],
            disabled: summary.counts[value] === 0,
          }))}
          selected={filter}
          onSelect={setFilter}
          onClose={() => setFiltering(false)}
        />
      ) : null}

      <ChooseTabsSheet
        visible={choosingTabs && step === 'pick'}
        tabs={file?.tabs ?? NO_TABS}
        ticks={ticks}
        onTicks={setTicks}
        onClose={() => setChoosingTabs(false)}
        onContinue={afterFile}
      />
      <ChooseOccasionsSheet
        visible={choosing && step === 'columns'}
        index={occasions}
        items={transactions}
        context={context}
        choices={choices}
        onChoices={setChoices}
        onClose={() => setChoosing(false)}
        onContinue={toReview}
      />
      <DiscardSheet
        visible={leaving !== null}
        onStay={() => setLeaving(null)}
        onDiscard={() => {
          setLeaving(null);
          if (leaving === 'pick') void pick();
          else router.back();
        }}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  content: { flex: 1 },
  // The side margin is the list's: `GroupedRow` reaches into it for the card's shadow.
  list: {
    flexGrow: 1,
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space4,
    paddingBottom: spacing.space4,
  },
  body: { padding: spacing.space4, gap: spacing.space4 },
  // The filter in use at the start, the button that opens the choices at the end.
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  filterGap: { flex: 1 },
  // `row` stretches both buttons to the taller one, when a label wraps at a large font size.
  pair: { flexDirection: 'row', gap: spacing.space3 },
  pairMain: { flex: 1.2, flexDirection: 'row' },
  pairOther: { flex: 1, flexDirection: 'row' },
  actions: { paddingHorizontal: spacing.space6, paddingTop: spacing.space3, gap: spacing.space3 },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
}));
