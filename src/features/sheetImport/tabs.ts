import { droppedDetails, type PersonDetail } from '@/services/sheetImport/personDetails';

import {
  addTotals,
  buildReview,
  columnsReady,
  detectColumns,
  foldLabel,
  type ImportColumn,
  type ImportItem,
  isTotalLabel,
  readAmount,
  type ReviewContext,
  type ReviewData,
  type ReviewEntry,
  settledItem,
  type SheetTable,
} from './plan';
import type { PeopleDetails, PersonDetails } from './workbookTables';

/**
 * Sheet import, a file with several tabs, pure part (spec 019; Zaki, Jan 2). Every tab with names
 * and amounts is listed for the user to choose from, wherever it stands in the file. The ones read
 * by their own headers start ticked. A tab that repeats the others' totals would count the money
 * twice, and one whose headers aren't known can't be read yet, so both are listed unticked. Any
 * other tab (a cover) isn't listed. The ticked tabs give one review, each read with the columns of
 * its own headers.
 */

/** `data`: read by its headers. `summary`: other tabs' totals. `unmatched`: headers not known. */
export type TabKind = 'data' | 'summary' | 'unmatched';

export interface SheetTab {
  /** Its place in the file. */
  id: number;
  /** As in Excel; empty for a CSV. */
  name: string;
  /** Each row's line is unique in the whole file (`uniqueLines`). */
  table: SheetTable;
  kind: TabKind;
  /** Its rows, without the title and total ones. */
  rows: number;
  paidMinor: bigint;
  receivedMinor: bigint;
}

/** Any of these in a tab's name says that it sums up the others. */
const SUMMARY_WORDS = new Set(
  ['ملخص', 'الملخص', 'خلاصة', 'الخلاصة', 'summary', 'overview', 'recap'].map(foldLabel),
);
const isSummaryName = (name: string) =>
  isTotalLabel(name) ||
  name.split(/[^\p{L}\p{M}]+/u).some((word) => SUMMARY_WORDS.has(foldLabel(word)));

const SERIAL = new Set(['م', 'مسلسل', 'رقم', 'الرقم', 'no', 'serial', 'id'].map(foldLabel));
/** The header of a column that only numbers the rows. */
const isSerial = (header: string) => header.trim() === '#' || SERIAL.has(foldLabel(header));
/** The pound beside a header ("المجموع (ج.م)"), and never the same letters inside a word. */
const CURRENCY = /(?<!\p{L})(ج\.?\s*م|جنيه|جنية|EGP|LE)(?!\p{L})/giu;

const nameColumn = (columns: readonly ImportColumn[]) =>
  columns.find((c) => c.target === 'name')?.index ?? null;
const named = (cells: readonly string[], index: number | null) =>
  index === null ? '' : (cells[index] ?? '');

/**
 * What a tab without the needed headers looks like: a column of words beside one of amounts is a
 * list with other headers, and beside totals alone a summary. One that is a summary by its name
 * needs no words: its rows can be the years. `null`: it has no names or no amounts.
 */
function guessKind(
  table: SheetTable,
  columns: readonly ImportColumn[],
  summary: boolean,
): TabKind | null {
  const cells = (index: number) =>
    table.rows.filter((r) => !r.title).map((r) => (r.cells[index] ?? '').trim());
  const words = columns.some(
    (c) => c.type === 'text' && cells(c.index).some((v) => /\p{L}/u.test(v)),
  );
  const numbers = columns.filter(
    (c) =>
      c.type === 'number' &&
      (table.headerless || !isSerial(c.header)) &&
      cells(c.index).some((v) => {
        const amount = readAmount(v);
        return amount.ok && amount.minor > 0;
      }),
  );
  if (numbers.length === 0 || !(words || summary)) return null;
  const total = (c: ImportColumn) => isTotalLabel(c.header.replace(CURRENCY, ' '));
  return summary || (!table.headerless && numbers.every(total)) ? 'summary' : 'unmatched';
}

/** The tab with its kind, judged by itself; `null`: not one to list. */
function readTab(id: number, name: string, table: SheetTable): SheetTab | null {
  const columns = detectColumns(table);
  // The day is only for rows with none: nothing of it is kept.
  const { items } = buildReview(table, columns, '2000-01-01');
  const summary = isSummaryName(name);
  const own = summary ? 'summary' : 'data';
  const kind = !columnsReady(columns)
    ? guessKind(table, columns, summary)
    : items.length > 0
      ? own
      : null;
  if (kind === null) return null;
  const sum = (direction: ImportItem['direction']) =>
    items.reduce((n, i) => (i.direction === direction ? n + BigInt(i.amountMinor ?? 0) : n), 0n);
  const nameIndex = nameColumn(columns);
  return {
    id,
    name,
    table,
    kind,
    rows: table.rows.filter((r) => !r.title && !isTotalLabel(named(r.cells, nameIndex))).length,
    paidMinor: sum('PAID'),
    receivedMinor: sum('RECEIVED'),
  };
}

/**
 * A tab whose two sums are the other data tabs' sums is their summary, whatever its name. With one
 * other tab only, two short lists can be equal by chance: then it must also be shorter, with every
 * name of it in the other.
 */
function sumsUpOthers(tab: SheetTab, tabs: readonly SheetTab[]): boolean {
  const withMoney = (t: SheetTab) =>
    t.kind === 'data' && (t.paidMinor !== 0n || t.receivedMinor !== 0n);
  if (!withMoney(tab)) return false;
  const others = tabs.filter((t) => t !== tab && withMoney(t));
  if (others.length === 0) return false;
  const paid = others.reduce((n, t) => n + t.paidMinor, 0n);
  const received = others.reduce((n, t) => n + t.receivedMinor, 0n);
  if (tab.paidMinor !== paid || tab.receivedMinor !== received) return false;
  if (others.length > 1) return true;
  const names = (t: SheetTab) => {
    const index = nameColumn(detectColumns(t.table));
    return t.table.rows
      .map((r) => named(r.cells, index))
      .filter((n) => n.trim() !== '' && !isTotalLabel(n))
      .map(foldLabel);
  };
  const theirs = new Set(names(others[0]));
  return tab.rows < others[0].rows && names(tab).every((n) => theirs.has(n));
}

/** The tabs to choose from, in the file's order. */
export function listTabs(sheets: readonly { name: string; table: SheetTable }[]): SheetTab[] {
  const tabs = sheets.flatMap(({ name, table }, id) => readTab(id, name, table) ?? []);
  return tabs.map((tab) => (sumsUpOthers(tab, tabs) ? { ...tab, kind: 'summary' } : tab));
}

/** The only tab there is to read: a CSV, or a file with no tab to list. */
export const onlyTab = (table: SheetTable, name = ''): SheetTab =>
  readTab(0, name, table) ?? {
    id: 0,
    name,
    table,
    kind: 'unmatched',
    rows: table.rows.length,
    paidMinor: 0n,
    receivedMinor: 0n,
  };

/** Ticked before the user touches anything. */
export const firstTicks = (tabs: readonly SheetTab[]): ReadonlySet<number> =>
  new Set((tabs.length === 1 ? tabs : tabs.filter((t) => t.kind === 'data')).map((t) => t.id));

/**
 * The tables with their rows' lines made unique across the file: rows and occasions are both told
 * by line. The first table keeps its own.
 */
export function uniqueLines(tables: readonly SheetTable[]): SheetTable[] {
  let past = 0;
  return tables.map((table) => {
    const from = past;
    past += table.rows.at(-1)?.line ?? 0;
    return from === 0
      ? table
      : { ...table, rows: table.rows.map((r) => ({ ...r, line: r.line + from })) };
  });
}

/** Tabs with the same headers, and what each of their columns means. */
export interface TabGroup {
  key: string;
  tabs: SheetTab[];
  columns: ImportColumn[];
}

/** The same headers in the same order; a tab with none is only like itself. */
const headersKey = ({ id, table }: SheetTab) => {
  if (table.headerless) return `tab ${id}`;
  const headers = table.headers.map(foldLabel);
  while (headers.at(-1) === '') headers.pop();
  return JSON.stringify(headers);
};

/** The tabs by their headers. A group that `was` there keeps the columns as the user left them. */
export function groupTabs(tabs: readonly SheetTab[], was: readonly TabGroup[] = []): TabGroup[] {
  const groups = new Map<string, SheetTab[]>();
  for (const tab of tabs) {
    const key = headersKey(tab);
    groups.set(key, [...(groups.get(key) ?? []), tab]);
  }
  return [...groups].map(([key, own]) => ({
    key,
    tabs: own,
    columns:
      was.find((g) => g.key === key)?.columns ??
      detectColumns({ ...own[0].table, rows: own.flatMap((t) => t.table.rows) }),
  }));
}

/** The line of a person of the People tab: no row of a table has it. */
const NO_LINE = 0;

/**
 * One review of every tab, in the file's order. Someone with no amount is there once, and only when
 * no other row has their name. The people of Nuqta's own file (`people`) with no row come last. The
 * tabs' total rows add up only when every tab has one.
 */
export function reviewTabs(
  groups: readonly TabGroup[],
  today: string,
  people: PeopleDetails | null = null,
): ReviewData {
  const reviews = groups
    .flatMap(({ tabs, columns }) => tabs.map((tab) => ({ tab, columns })))
    .sort((a, b) => a.tab.id - b.tab.id)
    .map(({ tab, columns }) => buildReview(tab.table, columns, today));
  const all = reviews.flatMap((r) => r.items);
  const seen = new Set(all.filter((i) => !i.settled).map((i) => foldLabel(i.name)));
  const items = all.filter((item) => {
    if (!item.settled) return true;
    const key = foldLabel(item.name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const own = peopleWithoutRows(people, items).map((person, i) => ({
    ...settledItem(`person:${i}`, NO_LINE, person.name, today),
    person,
    note: person.notes ?? '',
  }));
  const totals = reviews.flatMap((r) => r.totals ?? []);
  return {
    items: [...items, ...own],
    totals: totals.length > 0 && totals.length === reviews.length ? addTotals(totals) : null,
  };
}

/**
 * The people of Nuqta's People tab who have no row among the transactions (by folded name, as the
 * import matches people), in the file's order. Nothing for a CSV or someone else's sheet.
 */
export function peopleWithoutRows(
  people: PeopleDetails | null,
  items: readonly { name: string }[],
): PersonDetails[] {
  const have = new Set(items.map((i) => foldLabel(i.name)));
  return [...(people ?? [])].filter(([key]) => !have.has(key)).map(([, p]) => p);
}

/**
 * What the import saves of the people with no amount: the file's details, or the row's note. The
 * note of someone from the People tab is their notes there, which the user may have edited.
 */
export function settledPeople(
  items: readonly ImportItem[],
  people?: PeopleDetails | null,
): PersonDetails[] {
  return items.map((item) => {
    const details = item.person ?? people?.get(foldLabel(item.name));
    return {
      name: item.name.trim(),
      phone: details?.phone ?? null,
      relationship: details?.relationship ?? null,
      notes: (item.person ? null : details?.notes) ?? (item.note.trim() || null),
    };
  });
}

/**
 * The details of Nuqta's own file that a new person is added without, by the row that says so: the
 * first ticked one of theirs among the rows shown.
 */
export function droppedByRow(
  entries: readonly ReviewEntry[],
  people: PeopleDetails | null,
  { existing, mode }: ReviewContext,
): ReadonlyMap<string, readonly PersonDetail[]> {
  const byRow = new Map<string, readonly PersonDetail[]>();
  if (!people) return byRow;
  const seen = new Set<string>();
  for (const entry of entries) {
    if (entry.kind === 'heading' || !entry.state.ticked) continue;
    const { item } = entry;
    const key = foldLabel(item.name);
    if (seen.has(key) || (mode === 'add' && existing.has(key))) continue;
    seen.add(key);
    const details = item.person ?? people.get(key);
    if (!details) continue;
    // The notes of someone from the People tab are the row's own note, checked there.
    const dropped = droppedDetails(details).filter((d) => !(item.person && d === 'notes'));
    if (dropped.length > 0) byRow.set(item.id, dropped);
  }
  return byRow;
}
