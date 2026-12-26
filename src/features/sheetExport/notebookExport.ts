import { defaultCountry, parsePhone } from '@/lib/phone';

import type { Cell, SheetColumn, WorkbookOptions, WorkbookSheet } from './xlsxWriter';

/**
 * Notebook export, pure part (owner, Dec 25): the whole notebook as two tabs of one Excel file, in
 * the app's language at the moment of export (headers, tab names, dates, file name; names, notes,
 * occasions and relationships stay as written).
 *
 * - Transactions: one row per transaction, grouped by person in name order, oldest first. Its
 *   name, date, received, paid and notes headers are names the sheet import matches on its own.
 * - People: one row per person with relationship, phone, how many transactions and the totals
 *   received and paid (no net figure, as on the person page), then the person's notes; a totals
 *   row at the end, which the import never reads as a person.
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
}

export function buildNotebook(
  persons: readonly ExportPerson[],
  transactions: readonly ExportTransaction[],
  language: ExportLanguage,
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

  const txColumns: SheetColumn[] = [
    { header: k.name, kind: 'text' },
    { header: k.date, kind: 'date' },
    { header: k.received, kind: 'money' },
    { header: k.paid, kind: 'money' },
    { header: k.occasion, kind: 'wrap' },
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

  return {
    sheets: [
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
    ],
    options: { rtl: language === 'ar', dateFormat: k.dateFormat },
    people: groups.length,
    transactions: transactions.length,
  };
}

/** `دفتر النقطة 2026-12-25.xlsx` or `Nuqta notebook 2026-12-25.xlsx`. */
export function exportFileName(language: ExportLanguage, today: string): string {
  return `${NOTEBOOK_COPY[language].file} ${today}.xlsx`;
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
