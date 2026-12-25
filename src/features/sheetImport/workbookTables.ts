import { NOTEBOOK_COPY } from '@/features/sheetExport/notebookExport';

import { foldLabel, type SheetTable, toTable } from './plan';
import type { XlsxSheet } from './xlsxReader';

/**
 * Picks the tables of an .xlsx for the import (owner, Dec 25). The transactions come from the
 * first tab that isn't Nuqta's People tab. When the file has that People tab (Nuqta's own export,
 * in Arabic or English, even saved again by Excel or Google Sheets), each person's relationship,
 * phone and notes are read from it for the people the import creates; its totals row is never
 * a person.
 */

export interface PersonDetails {
  phone: string | null;
  relationship: string | null;
  notes: string | null;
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

const isPeopleTab = (table: SheetTable) => {
  const headers = table.headers.map(foldLabel);
  return headers.some((h) => NAME.has(h)) && headers.some((h) => PEOPLE_ONLY.has(h));
};

export function workbookTables(sheets: readonly XlsxSheet[]): {
  table: SheetTable | null;
  people: PeopleDetails | null;
} {
  const tables = sheets
    .map((s) => toTable(s.rows.map((r) => r.map((c) => c.trim()))))
    .filter((t): t is SheetTable => t !== null);
  const peopleTab = tables.find(isPeopleTab) ?? null;
  const table = tables.find((t) => t !== peopleTab) ?? null;
  if (!peopleTab) return { table, people: null };

  const headers = peopleTab.headers.map(foldLabel);
  const at = (names: ReadonlySet<string>) => headers.findIndex((h) => names.has(h));
  const [name, relationship, phone, notes] = [NAME, RELATIONSHIP, PHONE, NOTES].map(at);
  const people = new Map<string, PersonDetails>();
  const cell = (cells: readonly string[], i: number) => {
    const v = i === -1 ? '' : (cells[i] ?? '').trim();
    return v === '' ? null : v;
  };
  for (const { cells } of peopleTab.rows) {
    const key = foldLabel(cells[name] ?? '');
    if (key === '' || TOTAL.has(key) || people.has(key)) continue;
    people.set(key, {
      relationship: cell(cells, relationship),
      phone: cell(cells, phone),
      notes: cell(cells, notes),
    });
  }
  return { table, people };
}
