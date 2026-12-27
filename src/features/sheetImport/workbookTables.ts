import { PERSON_NAME_MAX_LENGTH } from '@/features/persons/schemas';
import { NOTEBOOK_COPY } from '@/features/sheetExport/notebookExport';
import { OCCASION_TYPES, type OccasionType } from '@/types/occasions';

import { foldLabel, parseSheetDate, type SheetTable, toTable } from './plan';
import type { XlsxSheet } from './xlsxReader';

/**
 * Picks the tables of an .xlsx for the import (owner, Dec 25). The transactions come from the
 * first tab that isn't Nuqta's People tab. When the file has that People tab (Nuqta's own export,
 * in Arabic or English, even saved again by Excel or Google Sheets), each person's relationship,
 * phone and notes are read from it for the people the import creates; its totals row is never
 * a person. The people on that tab with no transactions in the file are added too (Zaki, Dec 25),
 * so an export brought back on an empty phone has everyone: see `peopleWithoutRows`.
 * The Occasions tab (Zaki, Dec 27) is never taken for the transactions; it is read as the file has
 * it, with each transaction row's own occasion. What the import does with them isn't decided yet.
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
  /** `other` when the cell is blank or names no type Nuqta knows. */
  type: OccasionType;
  date: string | null;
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
  key: 'name' | 'relationship' | 'phone' | 'personNotes' | 'count' | 'totalReceived',
) => new Set(copies.map((c) => foldLabel(c[key])));
const NAME = header('name');
const RELATIONSHIP = header('relationship');
const PHONE = header('phone');
const NOTES = header('personNotes');
const PEOPLE_ONLY = new Set([...header('count'), ...header('totalReceived')]);
const TOTAL = new Set(copies.map((c) => foldLabel(c.total)));
const set = (values: readonly string[]) => new Set(values.map(foldLabel));
const OCCASION = set(copies.map((c) => c.occasion));
const OCCASION_DATE = set(copies.map((c) => c.occasionDate));
const OCCASION_NUMBER = set(copies.map((c) => c.occasionNumber));
const TYPE = set(copies.map((c) => c.type));
const DATE = set(copies.map((c) => c.date));
const COUNT = header('count');
const OCCASION_NOTES = set(copies.map((c) => c.occasionNotes));
const TYPE_BY_LABEL = new Map<string, OccasionType>(
  copies.flatMap((c) => OCCASION_TYPES.map((type) => [foldLabel(c.types[type]), type] as const)),
);

const at = (table: SheetTable, names: ReadonlySet<string>) =>
  table.headers.findIndex((h) => names.has(foldLabel(h)));
const cell = (cells: readonly string[], i: number) => {
  const v = i === -1 ? '' : (cells[i] ?? '').trim();
  return v === '' ? null : v;
};

/** Title, type and count columns and no name column: a hand-made list of gifts has a name. */
const isOccasionsTab = (table: SheetTable) =>
  [OCCASION, TYPE, COUNT].every((names) => at(table, names) !== -1) && at(table, NAME) === -1;

const isPeopleTab = (table: SheetTable) => {
  const headers = table.headers.map(foldLabel);
  return headers.some((h) => NAME.has(h)) && headers.some((h) => PEOPLE_ONLY.has(h));
};

function fileOccasions(tab: SheetTable, table: SheetTable | null): FileOccasions {
  const [title, type, date, notes] = [OCCASION, TYPE, DATE, OCCASION_NOTES].map((n) => at(tab, n));
  const day = (value: string | null) => (value === null ? null : parseSheetDate(value));
  const count = (value: string | null) => (value === null ? null : Number(value) || null);
  const number = at(tab, OCCASION_NUMBER);
  const list = tab.rows.flatMap(({ cells }): FileOccasion[] => {
    const shown = cell(cells, title);
    if (shown === null) return [];
    return [
      {
        title: shown,
        type: TYPE_BY_LABEL.get(foldLabel(cell(cells, type) ?? '')) ?? 'other',
        date: day(cell(cells, date)),
        notes: cell(cells, notes),
        number: count(cell(cells, number)),
      },
    ];
  });
  const byLine = new Map<number, OccasionRef>();
  if (table) {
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
  table: SheetTable | null;
  people: PeopleDetails | null;
  occasions: FileOccasions | null;
} {
  const tables = sheets
    .map((s) => toTable(s.rows.map((r) => r.map((c) => c.trim()))))
    .filter((t): t is SheetTable => t !== null);
  const peopleTab = tables.find(isPeopleTab) ?? null;
  const occasionsTab = tables.find(isOccasionsTab) ?? null;
  const table = tables.find((t) => t !== peopleTab && t !== occasionsTab) ?? null;
  const occasions = occasionsTab ? fileOccasions(occasionsTab, table) : null;
  if (!peopleTab) return { table, people: null, occasions };

  const [name, relationship, phone, notes] = [NAME, RELATIONSHIP, PHONE, NOTES].map((n) =>
    at(peopleTab, n),
  );
  const people = new Map<string, PersonDetails>();
  for (const { cells } of peopleTab.rows) {
    const shown = (cells[name] ?? '').trim();
    const key = foldLabel(shown);
    if (key === '' || TOTAL.has(key) || people.has(key)) continue;
    people.set(key, {
      name: shown,
      relationship: cell(cells, relationship),
      phone: cell(cells, phone),
      notes: cell(cells, notes),
    });
  }
  return { table, people, occasions };
}

/**
 * The people of Nuqta's People tab who have no row among the transactions and aren't in the
 * notebook already (by folded name, as the import matches people), in the file's order. Names
 * the app couldn't keep are left out. Nothing for a CSV or someone else's sheet.
 */
export function peopleWithoutRows(
  people: PeopleDetails | null | undefined,
  items: readonly { name: string }[],
  existing: ReadonlyMap<string, unknown>,
): PersonDetails[] {
  if (!people) return [];
  const named = new Set(items.map((i) => foldLabel(i.name)));
  return [...people.entries()]
    .filter(
      ([key, p]) =>
        !named.has(key) && !existing.has(key) && p.name.length <= PERSON_NAME_MAX_LENGTH,
    )
    .map(([, p]) => p);
}
