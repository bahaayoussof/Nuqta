import { amountInputText } from '@/features/sheetImport/plan';

/**
 * Sheet export, pure part (owner, Dec 22): everything in Nuqta as one CSV that Excel and Google
 * Sheets open, and that Settings → Import from a sheet reads back. One row per transaction, in
 * the import's own columns (الاسم، دفعت، استلمت، التاريخ، ملاحظات, or their English names), then
 * the person's details. A person with no transactions still gets one row, with no amounts.
 *
 * Choices: rows grouped by person (name order), each person's transactions oldest first; amounts
 * as plain numbers (`1500`, `125.50`, no thousands separator, so a sheet reads them as numbers);
 * dates as `YYYY-MM-DD`; no totals row (it would get in the way of sorting and filtering); a
 * UTF-8 byte-order mark and CRLF line ends, so Excel opens the Arabic text as Arabic.
 */

export interface ExportPerson {
  id: string;
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
}

export interface ExportTransaction {
  id: string;
  person_id: string;
  /** The person's name from the join, for a transaction whose person isn't in the list. */
  person_name: string | null;
  occasion_title: string | null;
  direction: 'RECEIVED' | 'PAID';
  amount_minor: number;
  transaction_date: string;
  note: string | null;
  created_at: string;
}

export type ExportLanguage = 'ar' | 'en';

export const EXPORT_COLUMNS = [
  'name',
  'paid',
  'received',
  'date',
  'occasion',
  'notes',
  'relationship',
  'phone',
  'personNotes',
] as const;
export type ExportColumn = (typeof EXPORT_COLUMNS)[number];

/** Header names. The first five are names the import matches on its own. */
export const EXPORT_HEADERS: Record<ExportLanguage, Record<ExportColumn, string>> = {
  ar: {
    name: 'الاسم',
    paid: 'دفعت',
    received: 'استلمت',
    date: 'التاريخ',
    occasion: 'المناسبة',
    notes: 'ملاحظات',
    relationship: 'القرابة',
    phone: 'الموبايل',
    personNotes: 'ملاحظات عن الشخص',
  },
  en: {
    name: 'Name',
    paid: 'Paid',
    received: 'Received',
    date: 'Date',
    occasion: 'Occasion',
    notes: 'Notes',
    relationship: 'Relationship',
    phone: 'Phone',
    personNotes: 'Person notes',
  },
};

const LRM = '\u200e';

/**
 * A text cell a sheet must show as written. A cell starting with `=`, `+`, `-` or `@` would run
 * as a formula in Excel, so it starts with an invisible left-to-right mark instead (the import
 * drops it again).
 */
function textCell(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  return /^[=+\-@\t\r]/.test(text) ? LRM + text : text;
}

/** A phone number stays text (no lost leading 0, no `2.01E+11`) and reads left to right. */
function phoneCell(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  return text === '' ? '' : LRM + text;
}

/** RFC 4180: a cell with a comma, a quote or a line break is quoted, quotes doubled. */
function quote(cell: string): string {
  return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export interface ExportResult {
  /** The file's text, byte-order mark included. */
  text: string;
  people: number;
  transactions: number;
}

export function buildExportCsv(
  persons: readonly ExportPerson[],
  transactions: readonly ExportTransaction[],
  language: ExportLanguage,
): ExportResult {
  const collator = new Intl.Collator(language === 'en' ? 'en' : 'ar');
  const byPerson = new Map<string, ExportTransaction[]>();
  for (const t of transactions) {
    const list = byPerson.get(t.person_id);
    if (list) list.push(t);
    else byPerson.set(t.person_id, [t]);
  }

  const known = new Map(persons.map((p) => [p.id, p]));
  const groups: { name: string; person: ExportPerson | null; items: ExportTransaction[] }[] = [];
  for (const person of persons) {
    groups.push({ name: person.name.trim(), person, items: byPerson.get(person.id) ?? [] });
  }
  // A transaction whose person is no longer listed keeps the name the join gave it.
  for (const [personId, items] of byPerson) {
    if (known.has(personId)) continue;
    groups.push({ name: (items[0].person_name ?? '').trim(), person: null, items });
  }
  groups.sort((a, b) => collator.compare(a.name, b.name));

  const headers = EXPORT_HEADERS[language];
  const lines: string[][] = [EXPORT_COLUMNS.map((c) => headers[c])];

  for (const { name, person, items } of groups) {
    const details = [
      textCell(person?.relationship),
      phoneCell(person?.phone),
      textCell(person?.notes),
    ];
    if (items.length === 0) {
      lines.push([textCell(name), '', '', '', '', '', ...details]);
      continue;
    }
    const ordered = [...items].sort(
      (a, b) =>
        a.transaction_date.localeCompare(b.transaction_date) ||
        a.created_at.localeCompare(b.created_at),
    );
    for (const t of ordered) {
      const amount = amountInputText(t.amount_minor);
      lines.push([
        textCell(name),
        t.direction === 'PAID' ? amount : '',
        t.direction === 'RECEIVED' ? amount : '',
        t.transaction_date,
        textCell(t.occasion_title),
        textCell(t.note),
        ...details,
      ]);
    }
  }

  const text = '\ufeff' + lines.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
  return { text, people: groups.length, transactions: transactions.length };
}

/** `nuqta-2026-12-22.csv` */
export function exportFileName(today: string): string {
  return `nuqta-${today}.csv`;
}
