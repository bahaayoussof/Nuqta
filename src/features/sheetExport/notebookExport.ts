import arOccasions from '@/i18n/locales/ar/occasions.json';
import enOccasions from '@/i18n/locales/en/occasions.json';
import { defaultCountry, parsePhone } from '@/lib/phone';
import { normalizeForSearch } from '@/lib/search';
import type { OccasionType } from '@/types/occasions';

import type { Cell, SheetColumn, WorkbookOptions, WorkbookSheet } from './xlsxWriter';

/**
 * Notebook export, pure part (owner, Dec 25): the whole notebook as the tabs of one Excel file, in
 * the app's language at the moment of export (headers, tab names, dates, file name, occasion types;
 * names, notes, occasion titles and relationships stay as written).
 *
 * - Transactions: one row per transaction, grouped by person in name order, oldest first. Its
 *   name, date, received, paid and notes headers are names the sheet import matches on its own.
 * - People: one row per person with relationship, phone, how many transactions and the totals
 *   received and paid (no net figure, as on the person page), then the person's notes; a totals
 *   row at the end, which the import never reads as a person.
 * - Occasions (Zaki, Dec 27), only when there are any: one row per occasion, also one with no
 *   transactions, in the Occasions tab's order, with its type, date, how many transactions, the
 *   totals received and paid, and its notes. The Transactions tab then also has each occasion's
 *   date, which tells apart occasions of the same name. When two share name and date as well,
 *   both tabs also number them. The tab stays after the other two, so an older Nuqta still takes
 *   the transactions from the first.
 */

export interface ExportPerson {
  id: string;
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
}

export interface ExportOccasion {
  id: string;
  title: string;
  type: OccasionType;
  date: string | null;
  notes: string | null;
  created_at: string;
}

export interface ExportTransaction {
  id: string;
  person_id: string;
  /** The person's name from the join, for a transaction whose person isn't in the list. */
  person_name: string | null;
  occasion_id: string | null;
  occasion_title: string | null;
  direction: 'RECEIVED' | 'PAID';
  amount_minor: number;
  transaction_date: string;
  note: string | null;
  created_at: string;
}

export type ExportLanguage = 'ar' | 'en';

export const NOTEBOOK_COPY = {
  ar: {
    transactionsTab: 'المعاملات',
    peopleTab: 'الأشخاص',
    name: 'الاسم',
    date: 'التاريخ',
    received: 'استلمت',
    paid: 'دفعت',
    occasion: 'المناسبة',
    notes: 'ملاحظات',
    relationship: 'القرابة',
    phone: 'الموبايل',
    count: 'عدد المعاملات',
    totalReceived: 'إجمالي استلمت',
    totalPaid: 'إجمالي دفعت',
    personNotes: 'ملاحظات عن الشخص',
    total: 'الإجمالي',
    file: 'دفتر النقطة',
    dateFormat: 'dd/mm/yyyy',
    occasionsTab: 'المناسبات',
    occasionDate: 'تاريخ المناسبة',
    occasionNumber: 'رقم المناسبة',
    type: 'النوع',
    occasionNotes: 'ملاحظات عن المناسبة',
    types: arOccasions.types,
  },
  en: {
    transactionsTab: 'Transactions',
    peopleTab: 'People',
    name: 'Name',
    date: 'Date',
    received: 'Received',
    paid: 'Paid',
    occasion: 'Occasion',
    notes: 'Notes',
    relationship: 'Relationship',
    phone: 'Phone',
    count: 'Transactions',
    totalReceived: 'Total received',
    totalPaid: 'Total paid',
    personNotes: 'Person notes',
    total: 'Total',
    file: 'Nuqta notebook',
    dateFormat: 'd mmm yyyy',
    occasionsTab: 'Occasions',
    occasionDate: 'Occasion date',
    occasionNumber: 'Occasion number',
    type: 'Type',
    occasionNotes: 'Occasion notes',
    types: enOccasions.types,
  },
} as const;

const text = (value: string | null | undefined): Cell => {
  const v = (value ?? '').trim();
  return v === '' ? null : { kind: 'text', value: v };
};

/**
 * A stored phone (`+201012345678`) as people write it: `010 12345678` for the phone's own
 * country, `+966 50 123 4567` for any other; as stored when it doesn't parse.
 */
export function phoneText(stored: string | null): Cell {
  if (!stored) return null;
  try {
    const phone = parsePhone(stored);
    if (phone?.isValid()) {
      const own = phone.country === defaultCountry();
      return { kind: 'text', value: own ? phone.formatNational() : phone.formatInternational() };
    }
  } catch {
    // shown as stored
  }
  return text(stored);
}

export interface NotebookExport {
  sheets: WorkbookSheet[];
  options: WorkbookOptions;
  people: number;
  transactions: number;
  occasions: number;
}

/** Newest date first, undated last, then newest created first: the Occasions tab's order. */
function byDateDesc(a: ExportOccasion, b: ExportOccasion): number {
  return (b.date ?? '').localeCompare(a.date ?? '') || b.created_at.localeCompare(a.created_at);
}

/**
 * Each id's number among the occasions that share its name and date, oldest first; empty when no
 * two do. Names are compared as the import compares them.
 */
function sameNameNumbers(occasions: readonly ExportOccasion[]): ReadonlyMap<string, number> {
  const groups = new Map<string, ExportOccasion[]>();
  for (const o of occasions) {
    const key = `${normalizeForSearch(o.title).replace(/\s+/g, '')}|${o.date}`;
    const group = groups.get(key);
    if (group) group.push(o);
    else groups.set(key, [o]);
  }
  return new Map(
    [...groups.values()]
      .filter((group) => group.length > 1)
      .flatMap((group) =>
        [...group]
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((o, i) => [o.id, i + 1] as const),
      ),
  );
}

const numberCell = (value: number | undefined): Cell =>
  value === undefined ? null : { kind: 'count', value };

export function buildNotebook(
  persons: readonly ExportPerson[],
  transactions: readonly ExportTransaction[],
  language: ExportLanguage,
  occasions: readonly ExportOccasion[] = [],
): NotebookExport {
  const k = NOTEBOOK_COPY[language];
  const collator = new Intl.Collator(language === 'en' ? 'en' : 'ar');

  const byPerson = new Map<string, ExportTransaction[]>();
  for (const t of transactions) {
    const list = byPerson.get(t.person_id);
    if (list) list.push(t);
    else byPerson.set(t.person_id, [t]);
  }
  const known = new Set(persons.map((p) => p.id));
  const groups: { name: string; person: ExportPerson | null; items: ExportTransaction[] }[] = [
    ...persons.map((person) => ({
      name: person.name.trim(),
      person,
      items: byPerson.get(person.id) ?? [],
    })),
    // A transaction whose person is no longer listed keeps the name the join gave it.
    ...[...byPerson]
      .filter(([id]) => !known.has(id))
      .map(([, items]) => ({ name: (items[0].person_name ?? '').trim(), person: null, items })),
  ];
  groups.sort((a, b) => collator.compare(a.name, b.name));

  const hasOccasions = occasions.length > 0;
  const occasionDates = new Map(occasions.map((o) => [o.id, o.date]));
  const numbers = sameNameNumbers(occasions);
  const dateCell = (iso: string | null | undefined): Cell => (iso ? { kind: 'date', iso } : null);

  const txColumns: SheetColumn[] = [
    { header: k.name, kind: 'text' },
    { header: k.date, kind: 'date' },
    { header: k.received, kind: 'money' },
    { header: k.paid, kind: 'money' },
    { header: k.occasion, kind: 'wrap' },
    ...(hasOccasions ? [{ header: k.occasionDate, kind: 'date' } as const] : []),
    ...(numbers.size > 0 ? [{ header: k.occasionNumber, kind: 'count' } as const] : []),
    { header: k.notes, kind: 'wrap' },
    { header: k.relationship, kind: 'text' },
    { header: k.phone, kind: 'text' },
  ];
  const peopleColumns: SheetColumn[] = [
    { header: k.name, kind: 'text' },
    { header: k.relationship, kind: 'text' },
    { header: k.phone, kind: 'text' },
    { header: k.count, kind: 'count' },
    { header: k.totalReceived, kind: 'money' },
    { header: k.totalPaid, kind: 'money' },
    { header: k.personNotes, kind: 'wrap' },
  ];

  const txRows: Cell[][] = [];
  const peopleRows: Cell[][] = [];
  let allReceived = 0n;
  let allPaid = 0n;
  for (const { name, person, items } of groups) {
    const ordered = [...items].sort(
      (a, b) =>
        a.transaction_date.localeCompare(b.transaction_date) ||
        a.created_at.localeCompare(b.created_at),
    );
    let received = 0n;
    let paid = 0n;
    for (const t of ordered) {
      const amount: Cell = {
        kind: 'money',
        minor: t.amount_minor,
        tone: t.direction === 'RECEIVED' ? 'received' : 'paid',
      };
      if (t.direction === 'RECEIVED') received += BigInt(t.amount_minor);
      else paid += BigInt(t.amount_minor);
      txRows.push([
        text(name),
        { kind: 'date', iso: t.transaction_date },
        t.direction === 'RECEIVED' ? amount : null,
        t.direction === 'PAID' ? amount : null,
        text(t.occasion_title),
        ...(hasOccasions ? [dateCell(occasionDates.get(t.occasion_id ?? ''))] : []),
        ...(numbers.size > 0 ? [numberCell(numbers.get(t.occasion_id ?? ''))] : []),
        text(t.note),
        text(person?.relationship),
        phoneText(person?.phone ?? null),
      ]);
    }
    allReceived += received;
    allPaid += paid;
    peopleRows.push([
      text(name),
      text(person?.relationship),
      phoneText(person?.phone ?? null),
      { kind: 'count', value: items.length },
      received > 0n ? { kind: 'money', minor: received, tone: 'received' } : null,
      paid > 0n ? { kind: 'money', minor: paid, tone: 'paid' } : null,
      text(person?.notes),
    ]);
  }

  const sheets: WorkbookSheet[] = [
    { name: k.transactionsTab, columns: txColumns, rows: txRows },
    {
      name: k.peopleTab,
      columns: peopleColumns,
      rows: peopleRows,
      total: [
        { kind: 'text', value: k.total },
        null,
        null,
        { kind: 'count', value: transactions.length },
        { kind: 'money', minor: allReceived, tone: 'received' },
        { kind: 'money', minor: allPaid, tone: 'paid' },
        null,
      ],
    },
  ];
  if (hasOccasions) sheets.push(occasionSheet(occasions, transactions, numbers, language));
  return {
    sheets,
    options: { rtl: language === 'ar', dateFormat: k.dateFormat },
    people: groups.length,
    transactions: transactions.length,
    occasions: occasions.length,
  };
}

function occasionSheet(
  occasions: readonly ExportOccasion[],
  transactions: readonly ExportTransaction[],
  numbers: ReadonlyMap<string, number>,
  language: ExportLanguage,
): WorkbookSheet {
  const k = NOTEBOOK_COPY[language];
  const sums = new Map<string, { count: number; received: bigint; paid: bigint }>();
  for (const t of transactions) {
    if (!t.occasion_id) continue;
    const sum = sums.get(t.occasion_id) ?? { count: 0, received: 0n, paid: 0n };
    sum.count += 1;
    if (t.direction === 'RECEIVED') sum.received += BigInt(t.amount_minor);
    else sum.paid += BigInt(t.amount_minor);
    sums.set(t.occasion_id, sum);
  }
  return {
    name: k.occasionsTab,
    columns: [
      { header: k.occasion, kind: 'text' },
      { header: k.type, kind: 'text' },
      { header: k.date, kind: 'date' },
      { header: k.count, kind: 'count' },
      { header: k.totalReceived, kind: 'money' },
      { header: k.totalPaid, kind: 'money' },
      { header: k.occasionNotes, kind: 'wrap' },
      ...(numbers.size > 0 ? [{ header: k.occasionNumber, kind: 'count' } as const] : []),
    ],
    rows: [...occasions].sort(byDateDesc).map((o): Cell[] => {
      const { count, received, paid } = sums.get(o.id) ?? { count: 0, received: 0n, paid: 0n };
      return [
        text(o.title),
        text(k.types[o.type]),
        o.date ? { kind: 'date', iso: o.date } : null,
        { kind: 'count', value: count },
        received > 0n ? { kind: 'money', minor: received, tone: 'received' } : null,
        paid > 0n ? { kind: 'money', minor: paid, tone: 'paid' } : null,
        text(o.notes),
        ...(numbers.size > 0 ? [numberCell(numbers.get(o.id))] : []),
      ];
    }),
  };
}

/** `دفتر النقطة 2026-12-25.xlsx` or `Nuqta notebook 2026-12-25.xlsx`. */
export function exportFileName(language: ExportLanguage, today: string): string {
  return `${NOTEBOOK_COPY[language].file} ${today}.xlsx`;
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
