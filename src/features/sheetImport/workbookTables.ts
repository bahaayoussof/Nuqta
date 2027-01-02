import { NOTEBOOK_COPY } from '@/features/sheetExport/notebookExport';

import { foldLabel, type ImportItem, parseSheetDate, type SheetTable, toTable } from './plan';
import { listTabs, onlyTab, type SheetTab, uniqueLines } from './tabs';
import type { XlsxSheet } from './xlsxReader';

/**
 * Picks the tables of an .xlsx for the import (owner, Dec 25): every tab worth choosing from
 * (`listTabs`; Zaki, Jan 2), none of them Nuqta's own People or Occasions tab. When the file has
 * that People tab (Nuqta's own export, in Arabic or English, even saved again by Excel or Google
 * Sheets), each person's relationship, phone and notes are read from it for the people the import
 * creates; its totals row is never a person. The people on that tab with no transactions in the
 * file are added too (Zaki, Dec 25), so an export brought back on an empty phone has everyone: see
 * `peopleWithoutRows`. Someone whose name was corrected among the transactions isn't one of them:
 * see `withCorrectedNames`. The Occasions tab (Zaki, Dec 27) is read as the file has it, with each
 * transaction row's own occasion.
 */

export interface PersonDetails {
  /** The name as the file has it. */
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
}

/** An occasion as the file has it. */
export interface FileOccasion {
  title: string;
  date: string | null;
  /** The date cell holds something that isn't a date. */
  dateProblem?: true;
  notes: string | null;
  /** Tells apart occasions that share name and date; null when only one has them. */
  number: number | null;
}

/** Which occasion a transaction row names: its title and, when it has them, date and number. */
export interface OccasionRef {
  title: string;
  date: string | null;
  number: number | null;
}

export interface FileOccasions {
  list: FileOccasion[];
  /** By the transaction row's line in the file. */
  byLine: ReadonlyMap<number, OccasionRef>;
}

/** By folded name. */
export type PeopleDetails = ReadonlyMap<string, PersonDetails>;

const copies = Object.values(NOTEBOOK_COPY);
const header = (
  key: 'name' | 'relationship' | 'phone' | 'personNotes' | 'count' | 'totalReceived' | 'totalPaid',
) => new Set(copies.map((c) => foldLabel(c[key])));
const NAME = header('name');
const RELATIONSHIP = header('relationship');
const PHONE = header('phone');
const NOTES = header('personNotes');
const TOTAL = new Set(copies.map((c) => foldLabel(c.total)));
const set = (values: readonly string[]) => new Set(values.map(foldLabel));
const OCCASION = set(copies.map((c) => c.occasion));
const OCCASION_DATE = set(copies.map((c) => c.occasionDate));
const OCCASION_NUMBER = set(copies.map((c) => c.occasionNumber));
const DATE = set(copies.map((c) => c.date));
const COUNT = header('count');
const TOTAL_RECEIVED = header('totalReceived');
const TOTAL_PAID = header('totalPaid');
const OCCASION_NOTES = set(copies.map((c) => c.occasionNotes));

const at = (table: SheetTable, names: ReadonlySet<string>) =>
  table.headers.findIndex((h) => names.has(foldLabel(h)));
const cell = (cells: readonly string[], i: number) => {
  const v = i === -1 ? '' : (cells[i] ?? '').trim();
  return v === '' ? null : v;
};

/**
 * Title, count and both totals and no name column: a hand-made list of gifts has a name. A file from
 * a build that still exported a type column reads the same; the column is ignored.
 */
const isOccasionsTab = (table: SheetTable) =>
  [OCCASION, COUNT, TOTAL_RECEIVED, TOTAL_PAID].every((names) => at(table, names) !== -1) &&
  at(table, NAME) === -1;

/** Every header the export gives it but the notes: a hand-made list can have a total of its own. */
const isPeopleTab = (table: SheetTable) =>
  [NAME, RELATIONSHIP, PHONE, COUNT, TOTAL_RECEIVED, TOTAL_PAID].every(
    (names) => at(table, names) !== -1,
  );

function fileOccasions(tab: SheetTable, tables: readonly SheetTable[]): FileOccasions {
  const [title, date, notes] = [OCCASION, DATE, OCCASION_NOTES].map((n) => at(tab, n));
  const day = (value: string | null) => (value === null ? null : parseSheetDate(value));
  const count = (value: string | null) => (value === null ? null : Number(value) || null);
  const number = at(tab, OCCASION_NUMBER);
  const list = tab.rows.flatMap(({ cells }): FileOccasion[] => {
    const shown = cell(cells, title);
    if (shown === null) return [];
    const written = cell(cells, date);
    const read = day(written);
    return [
      {
        title: shown,
        date: read,
        ...(written !== null && read === null && { dateProblem: true }),
        notes: cell(cells, notes),
        number: count(cell(cells, number)),
      },
    ];
  });
  const byLine = new Map<number, OccasionRef>();
  for (const table of tables) {
    const [name, when, which] = [OCCASION, OCCASION_DATE, OCCASION_NUMBER].map((n) => at(table, n));
    for (const { line, cells } of table.rows) {
      const shown = cell(cells, name);
      if (shown === null) continue;
      byLine.set(line, {
        title: shown,
        date: day(cell(cells, when)),
        number: count(cell(cells, which)),
      });
    }
  }
  return { list, byLine };
}

export function workbookTables(sheets: readonly XlsxSheet[]): {
  /** To choose from. With none worth listing, the first one, so its columns can be looked at. */
  tabs: SheetTab[];
  /** The transactions' table: the first tab's that is read by its headers, else the first tab's. */
  table: SheetTable | null;
  people: PeopleDetails | null;
  occasions: FileOccasions | null;
  /** The tab of Nuqta's own transactions, when it is among `tabs`: `people` belong with it. */
  ownTab: number | null;
} {
  const all = sheets.flatMap((s) => {
    const table = toTable(s.rows.map((r) => r.map((c) => c.trim())));
    return table ? [{ name: s.name.trim(), table }] : [];
  });
  const peopleTab = all.find((t) => isPeopleTab(t.table))?.table ?? null;
  const occasionsTab = all.find((t) => isOccasionsTab(t.table))?.table ?? null;
  const rest = all.filter((t) => !isPeopleTab(t.table) && !isOccasionsTab(t.table));
  const tables = uniqueLines(rest.map((t) => t.table));
  const listed = listTabs(rest.map(({ name }, i) => ({ name, table: tables[i] })));
  const tabs = listed.length > 0 || rest.length === 0 ? listed : [onlyTab(tables[0], rest[0].name)];
  const table = (tabs.find((t) => t.kind === 'data') ?? tabs.at(0))?.table ?? null;
  const occasions = occasionsTab ? fileOccasions(occasionsTab, tables) : null;
  if (!peopleTab) return { tabs, table, people: null, occasions, ownTab: null };

  const [name, relationship, phone, notes] = [NAME, RELATIONSHIP, PHONE, NOTES].map((n) =>
    at(peopleTab, n),
  );
  const count = at(peopleTab, COUNT);
  const people = new Map<string, PersonDetails>();
  const counts: { key: string; rows: number }[] = [];
  for (const { cells } of peopleTab.rows) {
    const shown = (cells[name] ?? '').trim();
    const key = foldLabel(shown);
    if (key === '' || TOTAL.has(key)) continue;
    counts.push({ key, rows: Number(cells[count] || NaN) });
    if (people.has(key)) continue;
    people.set(key, {
      name: shown,
      relationship: cell(cells, relationship),
      phone: cell(cells, phone),
      notes: cell(cells, notes),
    });
  }
  // Nuqta's own transactions, when the user added tabs of theirs to its file.
  const own = tables.find((t) => at(t, PHONE) !== -1 && at(t, RELATIONSHIP) !== -1) ?? table;
  return {
    tabs,
    table,
    people: withCorrectedNames(people, counts, own),
    occasions,
    ownTab: tabs.find((t) => t.table === own)?.id ?? null,
  };
}

/**
 * The People tab after a name was corrected among the transactions only: the person goes under the
 * new name with all their details, instead of being there twice. Nuqta writes the transactions
 * person by person, in this tab's order and as many as its count says, so a row's place tells whose
 * it was. That is trusted only while everyone who still has rows has them in their own place and
 * the row still carries that person's phone and relationship; in a file that was sorted, or had rows
 * taken out, nobody is moved.
 */
function withCorrectedNames(
  people: ReadonlyMap<string, PersonDetails>,
  counts: readonly { key: string; rows: number }[],
  table: SheetTable | null,
): PeopleDetails {
  if (!table || counts.some(({ rows }) => !Number.isInteger(rows) || rows < 0)) return people;
  const total = counts.reduce((n, { rows }) => n + rows, 0);
  if (table.rows.length < total) return people;
  const [name, phone, relationship] = [NAME, PHONE, RELATIONSHIP].map((n) => at(table, n));
  const nameAt = (cells: readonly string[]) => foldLabel(cells[name] ?? '');
  const present = new Set(table.rows.map(({ cells }) => nameAt(cells)));

  const corrected: { from: string; to: string }[] = [];
  let next = 0;
  for (const { key, rows } of counts) {
    const own = table.rows.slice(next, next + rows).map(({ cells }) => cells);
    next += rows;
    if (present.has(key)) {
      if (own.some((cells) => nameAt(cells) !== key && people.has(nameAt(cells)))) return people;
      continue;
    }
    const names = new Set(own.map(nameAt));
    const details = people.get(key)!;
    const theirs = own.every(
      (cells) =>
        cell(cells, phone) === details.phone && cell(cells, relationship) === details.relationship,
    );
    const [to] = names;
    if (names.size === 1 && to !== '' && theirs) corrected.push({ from: key, to });
  }
  if (corrected.length === 0) return people;

  const result = new Map(people);
  for (const { from, to } of corrected) {
    const details = people.get(from)!;
    result.delete(from);
    const shown = table.rows.find(({ cells }) => nameAt(cells) === to)!.cells[name] ?? '';
    result.set(to, joinDetails(result.get(to), details, shown));
  }
  return result;
}

/** One person who was two in the file: what the first has, and the rest from the other. */
const joinDetails = (
  has: PersonDetails | undefined,
  other: PersonDetails,
  name: string,
): PersonDetails => ({
  name: has?.name ?? name,
  relationship: has?.relationship ?? other.relationship,
  phone: has?.phone ?? other.phone,
  notes: has?.notes ?? other.notes,
});

/**
 * The same for a name corrected in the review: the details go with it to the new name. Only when no
 * row is left under the old one and they all went to one name; else the edited row is somebody
 * else's, and the details stay where they are.
 */
export function withEditedNames(
  people: PeopleDetails | null,
  items: readonly ImportItem[],
): PeopleDetails | null {
  if (!people) return null;
  const now = new Set(items.map((i) => foldLabel(i.name)));
  const moved = new Map<string, Map<string, string>>();
  for (const { name, sheetName = name } of items) {
    const [from, to] = [foldLabel(sheetName), foldLabel(name)];
    if (from === to || to === '' || now.has(from)) continue;
    moved.set(from, (moved.get(from) ?? new Map<string, string>()).set(to, name));
  }
  const result = new Map(people);
  for (const [from, names] of moved) {
    const details = people.get(from);
    const [[to, name]] = names;
    if (details && names.size === 1) result.set(to, joinDetails(result.get(to), details, name));
  }
  return result;
}
