import { PERSON_NAME_MAX_LENGTH } from '@/features/persons/schemas';
import { TRANSACTION_NOTE_MAX_LENGTH } from '@/features/transactions/schemas';
import { parseIsoDate, toIsoDate } from '@/lib/dates';
import { cleanName } from '@/lib/names';
import { parseAmount } from '@/lib/money';
import { foldLabel, LABEL_GAPS } from '@/lib/search';
import { recordedKey } from '@/services/sheetImport/recordedKey';

import type { PersonDetails } from './workbookTables';

export { foldLabel, recordedKey };

/**
 * Sheet import, pure part (owner spec, 2026-12-14). The sheet's columns are given a meaning
 * (الاسم، دفعت، استلمت، ملاحظات، التاريخ، تجاهل, or a name the user types); every row then gives
 * one review item per amount: what you paid (دفعت → PAID) and what you received (استلمت →
 * RECEIVED). A row with a name and no amount gives a `settled` item: a person with no transactions
 * (Zaki, Jan 2). The user can leave any item out or edit it before anything is saved. A totals row
 * is left out and checked against the sums of the items being added. A file with several tabs goes
 * through `tabs.ts`, which builds each one's review with this.
 */

/** What a column means. `custom` keeps the column under a name the user typed. */
export type ColumnTarget = 'name' | 'paid' | 'received' | 'notes' | 'date' | 'ignore' | 'custom';
/** The fixed choices, in menu order (`custom` is the last menu item, typed separately). */
export const COLUMN_TARGETS = ['name', 'paid', 'received', 'notes', 'date', 'ignore'] as const;
/** Targets one column at most can take. */
const SINGLE_TARGETS: ReadonlySet<ColumnTarget> = new Set([
  'name',
  'paid',
  'received',
  'notes',
  'date',
]);

export type ColumnType = 'text' | 'number' | 'date';
export const COLUMN_TYPES: readonly ColumnType[] = ['text', 'number', 'date'];

export interface ImportColumn {
  /** Position in the file (0-based). */
  index: number;
  /** The header exactly as in the sheet, trimmed. */
  header: string;
  type: ColumnType;
  target: ColumnTarget;
  /** The typed name when `target` is `custom`. */
  customName: string | null;
}

/** Header names matched on load (trimmed, Arabic letter forms and case folded). */
const HEADER_ALIASES: Record<'name' | 'paid' | 'received' | 'notes' | 'date', readonly string[]> = {
  name: ['الاسم', 'اسم', 'الاسماء', 'اسماء', 'name', 'names', 'person'],
  paid: ['دفعت', 'المدفوع', 'مدفوع', 'نقطة برة', 'نقطة برا', 'paid', 'given', 'gave'],
  received: ['استلمت', 'المستلم', 'مستلم', 'دين علينا', 'received', 'got'],
  notes: ['ملاحظات', 'ملاحظة', 'ملحوظة', 'ملحوظات', 'notes', 'note', 'comments'],
  date: ['التاريخ', 'تاريخ', 'date'],
};

/**
 * The words of a totals row's label. Every word of the label has to be one of these, with a total
 * among them ("المجموع الكلي", "إجمالي 2025"): a name that only starts like one ("مجموع الشلة") may
 * be somebody's gift, so it stays in the review for the user to judge.
 */
const TOTAL_WORDS = [
  'الاجمالي',
  'اجمالي',
  'الاجماليات',
  'المجموع',
  'مجموع',
  'total',
  'totals',
  'subtotal',
  'sum',
];
const TOTAL_QUALIFIERS = [
  ...['كلي', 'الكلي', 'عام', 'العام', 'نهائي', 'النهائي', 'كل', 'الكل', 'سنة', 'السنة'],
  ...['المبالغ', 'المبلغ', 'النقطة', 'نقطة', 'الحساب', 'المدفوع', 'المستلم', 'دفعت', 'استلمت'],
  ...['grand', 'overall', 'final', 'all', 'sub', 'amount', 'amounts', 'paid', 'received', 'year'],
];

const ALIAS_INDEX = new Map<string, ColumnTarget>(
  (Object.keys(HEADER_ALIASES) as (keyof typeof HEADER_ALIASES)[]).flatMap((target) =>
    HEADER_ALIASES[target].map((a) => [foldLabel(a), target] as const),
  ),
);
const TOTALS = new Set(TOTAL_WORDS.map(foldLabel));
const TOTALS_MORE = new Set(TOTAL_QUALIFIERS.map(foldLabel));

export interface SheetRow {
  line: number;
  cells: string[];
  /** One filled cell above a table with no headers: a title, unless it's a person with no amount. */
  title?: true;
}

export interface SheetTable {
  headers: string[];
  /** Data rows, each with its line number in the file (1 = header line). */
  rows: SheetRow[];
  /** The sheet has no header row: `headers` are the values of a row that is in `rows` too. */
  headerless?: true;
}

/** How far down the headers are looked for, under a title or a blank line or two. */
const HEADER_SEARCH_ROWS = 10;

/**
 * The headers: the first of the top rows that has a name column's header and another known one, or
 * else a name column's alone, or else the first row with more than one cell filled. What stands
 * above them is a title, not data. When that last one holds an amount or a date, the sheet has no
 * headers (unless its numbers are years: `isYears`): every row is data, and that row's own values
 * stand for the headers, only to tell the columns apart. Empty rows are dropped. `null` when nothing
 * is left.
 */
export function toTable(cells: string[][]): SheetTable | null {
  const lines = cells
    .map((row, i) => ({ line: i + 1, cells: row }))
    .filter((r) => r.cells.some((c) => c.trim() !== ''));
  if (lines.length === 0) return null;
  const top = lines.slice(0, HEADER_SEARCH_ROWS).map((r) => r.cells);
  const known = (row: string[]) =>
    new Set(row.filter((c) => !isPersonHere(c, row)).flatMap((c) => aliasOf(c) ?? []));
  let head = top.findIndex((row) => known(row).has('name') && known(row).size > 1);
  if (head === -1)
    head = top.findIndex((row) => row.some((c) => aliasOf(c) === 'name' && !isAsmaa(c)));
  const found = head !== -1;
  if (!found)
    head = Math.max(
      top.findIndex((row) => row.filter((c) => c.trim() !== '').length > 1),
      0,
    );
  const headers = lines[head].cells.map((h) => h.trim());
  if (found || !headers.some(isValue) || isYears(headers))
    return { headers, rows: lines.slice(head + 1) };
  const width = lines.reduce((n, { cells: row }) => Math.max(n, row.length), 0);
  return {
    headers: Array.from({ length: width }, (_, i) => headers[i] ?? ''),
    rows: lines.map((row, i) => (i < head ? { ...row, title: true } : row)),
    headerless: true,
  };
}

const aliasOf = (cell: string) => ALIAS_INDEX.get(foldLabel(cell));
/** "أسماء" is a header ("names") and a woman's name; beside an amount or a date it is the name. */
const isAsmaa = (cell: string) => foldLabel(cell) === foldLabel('أسماء');
const isPersonHere = (cell: string, row: readonly string[]) => isAsmaa(cell) && row.some(isValue);

/** An amount, a date or another number: what a row of data holds and a row of headers doesn't. */
function isValue(cell: string): boolean {
  const bare = toLatin(cell).replace(POUND, '');
  return /\d/.test(bare) && !/\p{L}/u.test(bare);
}

/**
 * A column for each year: "الشخص، 2024، 2025". ponytail: only years that follow each other, since
 * 2000 and 2050 on a row are more likely two amounts. A single year, or ones with gaps, still read
 * as amounts.
 */
function isYears(row: readonly string[]): boolean {
  const years = row.filter(isValue).map((c) => toLatin(c.trim()));
  const step = Number(years[1]) - Number(years[0]);
  return (
    Math.abs(step) === 1 &&
    years.every((y, i) => /^(19|20)\d\d$/.test(y) && Number(y) === Number(years[0]) + i * step)
  );
}

const DIGITS = /[٠-٩۰-۹]/g;
const toLatin = (text: string) => text.replace(DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10));

/** `dd/mm/yyyy` (also `-` or `.`) or `yyyy-mm-dd` (also `/`) → `YYYY-MM-DD`; else `null`. */
export function parseSheetDate(cell: string): string | null {
  const s = toLatin(cell.trim());
  let parts: [number, number, number] | null = null;
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) parts = [Number(m[1]), Number(m[2]), Number(m[3])];
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) parts = [Number(m[3]), Number(m[2]), Number(m[1])];
  if (!parts) return null;
  const iso = toIsoDate({ year: parts[0], month: parts[1], day: parts[2] });
  return parseIsoDate(iso) ? iso : null;
}

/** The Egyptian pound's signs and words around an amount. A lone £ isn't one (Zaki, Jan 2). */
const POUND = /ج\.?\s*م\.?|جنيه|جنية|EGP|LE|L\.E\.?|E£/gi;

/** What stands beside a number names something other than the Egyptian pound: "$", "ر.س", "USD". */
export const isForeign = (mark: string): boolean => /[\p{L}\p{Sc}]/u.test(mark.replace(POUND, ''));

type Amount = { ok: true; minor: number } | { ok: false; negative: boolean };

/**
 * A cell as an amount: blank and zero are 0; spaces, separators and the Egyptian pound's signs are
 * ignored. Another currency ($100) is not an amount: Nuqta counts in pounds (audit Dec 24, #31).
 */
export function readAmount(cell: string): Amount {
  let s = cell.replace(POUND, '').replace(/[\s ‎‏⁦-⁩]/g, '');
  if (s === '' || s === '-') return { ok: true, minor: 0 };
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-') || s.startsWith('−')) {
    negative = true;
    s = s.slice(1);
  }
  if (/^[0٠۰]+([.,٫][0٠۰]*)?$/.test(s)) return { ok: true, minor: 0 };
  if (negative) return { ok: false, negative: true };
  const parsed = parseAmount(s);
  return parsed.ok ? { ok: true, minor: parsed.minor } : { ok: false, negative: false };
}

function isTotalsRow(cells: readonly string[], nameIndex: number | null): boolean {
  return nameIndex !== null && isTotalLabel(cells[nameIndex] ?? '');
}

/** The label of a totals row, or of a total's column or tab: see `TOTAL_WORDS`. */
export function isTotalLabel(text: string): boolean {
  const words = toLatin(text)
    .split(LABEL_GAPS)
    .map(foldLabel)
    .filter((w) => w !== '');
  return (
    words.some((w) => TOTALS.has(w)) &&
    words.every((w) => TOTALS.has(w) || TOTALS_MORE.has(w) || /^\d+$/.test(w))
  );
}

/** A column's type from its values: all dates, all numbers, else text. */
function detectType(values: readonly string[]): ColumnType {
  const filled = values.map((v) => v.trim()).filter((v) => v !== '');
  if (filled.length === 0) return 'text';
  if (filled.every((v) => parseSheetDate(v) !== null)) return 'date';
  if (filled.every((v) => readAmount(v).ok || /^-?[\d٠-٩.,٫٬\s]+$/.test(toLatin(v))))
    return 'number';
  return 'text';
}

/**
 * The sheet's columns in file order, each with its type and a meaning when its header is an
 * obvious name (الاسم، دفعت، استلمت، ملاحظات، التاريخ, or English). Everything else starts as
 * تجاهل. A meaning is given to the first matching column only.
 */
export function detectColumns(table: SheetTable): ImportColumn[] {
  const taken = new Set<ColumnTarget>();
  const nameGuess = table.headers.findIndex((h) => aliasOf(h) === 'name');
  const dataRows = table.rows.filter(
    (r) => !r.title && !isTotalsRow(r.cells, nameGuess === -1 ? null : nameGuess),
  );
  return table.headers.map((header, index) => {
    let target = (table.headerless ? undefined : aliasOf(header)) ?? 'ignore';
    if (target !== 'ignore' && taken.has(target)) target = 'ignore';
    taken.add(target);
    return {
      index,
      header,
      type: detectType(dataRows.map((r) => r.cells[index] ?? '')),
      target,
      customName: null,
    };
  });
}

/** Meanings another column already has (they can't be picked for this one). */
export function takenTargets(columns: readonly ImportColumn[], except: number): Set<ColumnTarget> {
  return new Set(
    columns.filter((c) => c.index !== except && SINGLE_TARGETS.has(c.target)).map((c) => c.target),
  );
}

/** A typed column name that another column already uses, as its header or typed name. */
export function customNameTaken(
  columns: readonly ImportColumn[],
  except: number,
  name: string,
): boolean {
  const folded = foldLabel(name);
  if (folded === '') return false;
  return columns.some(
    (c) =>
      c.index !== except &&
      (foldLabel(c.header) === folded ||
        (c.target === 'custom' && foldLabel(c.customName ?? '') === folded)),
  );
}

/** Gives `target` to the column at `index`; any other column holding it goes back to تجاهل. */
export function assignTarget(
  columns: readonly ImportColumn[],
  index: number,
  target: ColumnTarget,
  customName: string | null = null,
): ImportColumn[] {
  return columns.map((c) => {
    if (c.index === index)
      return { ...c, target, customName: target === 'custom' ? customName : null };
    if (SINGLE_TARGETS.has(target) && c.target === target)
      return { ...c, target: 'ignore', customName: null };
    return c;
  });
}

/** Moves the column at list position `from` to `to` (the review uses this order). */
export function moveColumn(columns: readonly ImportColumn[], from: number, to: number) {
  const next = [...columns];
  const [moved] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, moved);
  return next;
}

/** Ready for review: a name column and at least one money column. */
export function columnsReady(columns: readonly ImportColumn[]): boolean {
  const targets = new Set(columns.map((c) => c.target));
  return targets.has('name') && (targets.has('paid') || targets.has('received'));
}

export function columnCounts(columns: readonly ImportColumn[]) {
  const ignored = columns.filter((c) => c.target === 'ignore').length;
  return { mapped: columns.length - ignored, ignored };
}

export type Direction = 'RECEIVED' | 'PAID';
export type ItemIssue =
  'noName' | 'nameTooLong' | 'badAmount' | 'negativeAmount' | 'badDate' | 'noteTooLong';
export const ITEM_ISSUES: readonly ItemIssue[] = [
  'noName',
  'nameTooLong',
  'badAmount',
  'negativeAmount',
  'badDate',
  'noteTooLong',
];

/** One transaction to add: a sheet row gives one per amount. Or a person with none (`settled`). */
export interface ImportItem {
  id: string;
  line: number;
  name: string;
  direction: Direction;
  /** `null` until the amount is readable and positive. */
  amountMinor: number | null;
  /** Why `amountMinor` is `null`; cleared once the amount is edited. */
  amountProblem: 'badAmount' | 'negativeAmount' | null;
  /** The cell as written, shown while the amount can't be read. */
  amountText: string;
  date: string;
  /**
   * The date cell holds something that isn't a date (`date` is today until it is edited): the
   * item waits for an edit instead of being added with the wrong day (review Dec 24). A blank
   * cell is not a problem: it takes today, as before. A `settled` person keeps it for when they get
   * an amount.
   */
  dateProblem?: boolean;
  /** The sheet gives no date: `date` is only the day of the import, until the user picks one. */
  dateAssumed?: boolean;
  note: string;
  /**
   * The user's own tick. `null` until they touch the checkbox: ticked, unless the transaction is
   * already in Nuqta (`itemState`).
   */
  included: boolean | null;
  /**
   * The row has a name and no amount: a person to add with no transactions (Zaki, Jan 2).
   * `amountMinor` is `null`, and there's nothing to fix. An amount typed in the edit ends it.
   */
  settled?: true;
  /** A `settled` person of the People tab of Nuqta's own file, with what it says about them. */
  person?: PersonDetails;
  /** The name as the sheet has it, whatever it is edited to. */
  sheetName?: string;
}

/** What keeps an item out until it is edited; `null` when it can be added. */
export function itemIssue(item: ImportItem): ItemIssue | null {
  const name = item.name.trim();
  if (name === '') return 'noName';
  if (name.length > PERSON_NAME_MAX_LENGTH) return 'nameTooLong';
  if (!item.settled) {
    if (item.amountMinor === null) return item.amountProblem ?? 'badAmount';
    if (item.dateProblem) return 'badDate';
  }
  if (item.note.trim().length > TRANSACTION_NOTE_MAX_LENGTH) return 'noteTooLong';
  return null;
}

/**
 * The sheet's own totals row, when it has one: per amount, `null` when the cell is blank or the
 * column isn't mapped, `'unreadable'` when it holds something that isn't an amount.
 */
export type SheetTotal = bigint | null | 'unreadable';
export interface SheetTotals {
  paidMinor: SheetTotal;
  receivedMinor: SheetTotal;
}

/**
 * A totals cell. Like `readAmount`, but with no per-transaction limit, since a total can pass it.
 */
export function readTotal(cell: string): SheetTotal {
  if (cell.trim() === '') return null;
  const amount = readAmount(cell);
  if (amount.ok) return BigInt(amount.minor);
  if (amount.negative) return 'unreadable';
  const s = toLatin(cell)
    .replace(POUND, '')
    .replace(/[\s\u00a0\u200e\u200f\u2066-\u2069,٬]/g, '')
    .replace(/٫/g, '.');
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  return m ? BigInt(m[1]) * 100n + BigInt((m[2] ?? '').padEnd(2, '0')) : 'unreadable';
}

/** A blank one leaves nothing to check against; one that can't be read never matches. */
export function addTotals(totals: readonly SheetTotals[]): SheetTotals {
  const add = (column: readonly SheetTotal[]): SheetTotal =>
    column.includes(null)
      ? null
      : column.reduce<SheetTotal>(
          (n, t) => (typeof n === 'bigint' && typeof t === 'bigint' ? n + t : 'unreadable'),
          0n,
        );
  return {
    paidMinor: add(totals.map((t) => t.paidMinor)),
    receivedMinor: add(totals.map((t) => t.receivedMinor)),
  };
}

const sumOf = (items: readonly ImportItem[], direction: Direction): bigint =>
  items.reduce((n, i) => (i.direction === direction ? n + BigInt(i.amountMinor ?? 0) : n), 0n);

/** The items add up to the sheet's total. A blank cell isn't checked; an unreadable one never fits. */
function fits(totals: SheetTotals, items: readonly ImportItem[]): boolean {
  const same = (total: SheetTotal, sum: bigint) => total === null || total === sum;
  return (
    same(totals.paidMinor, sumOf(items, 'PAID')) &&
    same(totals.receivedMinor, sumOf(items, 'RECEIVED'))
  );
}

/**
 * The total of the whole sheet, of its totals rows. The last one, unless it is only its own rows'
 * subtotal: then all the subtotals together. One that runs on from block to block, or that has no
 * rows of its own (a grand total), is the whole sheet's already.
 */
function sheetTotal(
  rows: readonly { totals: SheetTotals; own: boolean }[],
  items: readonly ImportItem[],
): SheetTotals | null {
  const last = rows.at(-1);
  if (!last) return null;
  if (!last.own || fits(last.totals, items)) return last.totals;
  return addTotals(rows.filter((r) => r.own).map((r) => r.totals));
}

export interface ReviewData {
  items: ImportItem[];
  totals: SheetTotals | null;
}

/**
 * Review items from the sheet: one per amount, in the row order, amounts in column order. Blank
 * and zero amounts give no item, and a name with nothing else gives a `settled` one; a negative or
 * unreadable amount gives a flagged item. Dates come from the date column (`dd/mm/yyyy` or
 * `yyyy-mm-dd`); a blank cell is `today`, and a cell that isn't a date is `today` flagged
 * (`dateProblem`) until edited. The notes column and every named column (in column order) make the
 * note.
 */
export function buildReview(
  table: SheetTable,
  columns: readonly ImportColumn[],
  today: string,
): ReviewData {
  const find = (target: ColumnTarget) => columns.find((c) => c.target === target)?.index ?? null;
  const nameIndex = find('name');
  const dateIndex = find('date');
  const money = columns.filter((c) => c.target === 'paid' || c.target === 'received');
  const noteColumns = columns.filter((c) => c.target === 'notes' || c.target === 'custom');
  const cell = (cells: readonly string[], index: number | null) =>
    index === null ? '' : (cells[index] ?? '').trim();

  const items: ImportItem[] = [];
  const totals: { totals: SheetTotals; own: boolean }[] = [];
  /** How many items there were at the last totals row. */
  let counted = 0;

  for (const { line, cells, title } of table.rows) {
    if (isTotalsRow(cells, nameIndex)) {
      const total = (target: 'paid' | 'received') => {
        const col = find(target);
        if (col === null) return null;
        return readTotal(cell(cells, col));
      };
      totals.push({
        totals: { paidMinor: total('paid'), receivedMinor: total('received') },
        own: items.length > counted,
      });
      counted = items.length;
      continue;
    }
    const name = cleanName(cell(cells, nameIndex));
    const note = noteColumns
      .map((c) => {
        const value = cell(cells, c.index);
        if (value === '') return null;
        return c.target === 'custom' ? `${c.customName ?? c.header}: ${value}` : value;
      })
      .filter((v): v is string => v !== null)
      .join('\n');
    const dateCell = cell(cells, dateIndex);
    const sheetDate = dateCell === '' ? null : parseSheetDate(dateCell);
    const dateProblem = dateCell !== '' && sheetDate === null;
    const date = sheetDate ?? today;

    const before = items.length;
    for (const column of money) {
      const text = cell(cells, column.index);
      const amount = readAmount(text);
      if (amount.ok && amount.minor === 0) continue;
      items.push({
        id: `${line}:${column.target}`,
        line,
        name,
        sheetName: name,
        direction: column.target === 'paid' ? 'PAID' : 'RECEIVED',
        amountMinor: amount.ok ? amount.minor : null,
        amountProblem: amount.ok ? null : amount.negative ? 'negativeAmount' : 'badAmount',
        amountText: text,
        date,
        dateProblem,
        dateAssumed: dateCell === '',
        note,
        included: null,
      });
    }
    if (items.length === before && money.length > 0 && foldLabel(name) !== '')
      items.push({
        ...settledItem(`${line}:settled`, line, name, date),
        direction: money[0].target === 'paid' ? 'PAID' : 'RECEIVED',
        dateProblem,
        dateAssumed: sheetDate === null,
        note,
        included: title ? false : null,
      });
  }
  return { items, totals: sheetTotal(totals, items) };
}

/** A person with no amount, as a review item. The direction is where its edit starts. */
export const settledItem = (id: string, line: number, name: string, date: string): ImportItem => ({
  id,
  line,
  name,
  sheetName: name,
  direction: 'PAID',
  amountMinor: null,
  amountProblem: null,
  amountText: '',
  date,
  dateAssumed: true,
  note: '',
  included: null,
  settled: true,
});

/**
 * What happens to names that already exist in Nuqta (one choice for all of them): the transactions
 * go to the person who is there (the default; Zaki, Dec 25), or another person gets made with that
 * name. To skip one, the user unticks its row.
 */
export type DuplicateMode = 'add' | 'create';

/** The people already in Nuqta by folded name: the person's id, or null when several share it. */
export type ExistingPeople = ReadonlyMap<string, string | null>;

/** What the review checks the sheet against. */
export interface ReviewContext {
  existing: ExistingPeople;
  /** The transactions already in Nuqta, by `recordedKey`. */
  recorded: ReadonlySet<string>;
  mode: DuplicateMode;
}

/** The review's groups, in the order they show. */
export const REVIEW_GROUPS = ['fix', 'existing', 'new', 'noAmount'] as const;
export type ReviewGroup = (typeof REVIEW_GROUPS)[number];

export interface ItemState {
  group: ReviewGroup;
  /** Why it waits for an edit. */
  issue: ItemIssue | null;
  /** It should go to the person with that name, and there is more than one: nobody can tell whose. */
  sharedName: boolean;
  /**
   * Its person already has a transaction with this type and amount: on this date (`same`), or, when
   * the sheet gives no date, on any (`amount`; Zaki, Dec 25). The day of the import says nothing
   * about when it happened, so the same file on another day would add everything again.
   */
  recorded: 'same' | 'amount' | null;
  /** A person with no amount whose name is in Nuqta: there's nothing to add. */
  known: boolean;
  /** Will be added. */
  ticked: boolean;
}

export function itemState(
  item: ImportItem,
  { existing, recorded, mode }: ReviewContext,
): ItemState {
  const person = existing.get(foldLabel(item.name));
  // Nothing of them is added, so there is nothing to fix either.
  const known = item.settled === true && person !== undefined;
  const issue = known ? null : itemIssue(item);
  if (item.settled && !issue) {
    const ticked = !known && (item.included ?? true);
    return { group: 'noAmount', issue, sharedName: false, recorded: null, known, ticked };
  }
  const group = issue ? 'fix' : person === undefined ? 'new' : 'existing';
  const joins = group === 'existing' && mode === 'add';
  const sharedName = joins && person === null;
  const date = item.dateAssumed ? null : item.date;
  const repeated =
    joins &&
    typeof person === 'string' &&
    recorded.has(recordedKey(person, item.direction, item.amountMinor!, date));
  return {
    group,
    issue,
    sharedName,
    recorded: repeated ? (item.dateAssumed ? 'amount' : 'same') : null,
    known: false,
    ticked: issue === null && !sharedName && (item.included ?? !repeated),
  };
}

/** What an import does with an item. */
export type ImportOutcome = 'added' | 'skipped' | 'failed';

/** One line of the import's result, kept as it was when the user pressed إضافة. */
export type ImportResultRow = Pick<ImportItem, 'id' | 'name' | 'amountMinor' | 'amountText'> & {
  outcome: ImportOutcome;
};

export function resultRows(review: ReviewData, context: ReviewContext): ImportResultRow[] {
  return review.items.map((item) => {
    const { issue, ticked } = itemState(item, context);
    return {
      id: item.id,
      name: item.name,
      amountMinor: item.amountMinor,
      amountText: item.amountText,
      outcome: issue ? 'failed' : ticked ? 'added' : 'skipped',
    };
  });
}

export interface ReviewSummary {
  /** Transactions that will be added. */
  toAdd: ImportItem[];
  /** People with no amount who will be added, each once, and none who has a transaction above. */
  people: ImportItem[];
  paidMinor: bigint;
  receivedMinor: bigint;
  /** Items per type, for the filter; people with no amount are in `all` only. */
  counts: { all: number; PAID: number; RECEIVED: number };
  totals: 'match' | 'mismatch' | 'none';
}

export function summarize(review: ReviewData, context: ReviewContext): ReviewSummary {
  const ticked = review.items.filter((item) => itemState(item, context).ticked);
  const toAdd = ticked.filter((item) => !item.settled);
  const named = new Set(toAdd.map((item) => foldLabel(item.name)));
  const people = ticked.filter((item) => {
    const key = foldLabel(item.name);
    if (!item.settled || named.has(key)) return false;
    named.add(key);
    return true;
  });
  const counts = { all: review.items.length, PAID: 0, RECEIVED: 0 };
  for (const item of review.items) if (!item.settled) counts[item.direction]++;
  let totals: ReviewSummary['totals'] = 'none';
  if (review.totals) {
    // The sheet's total has the transactions already in Nuqta too: leaving those out is no mistake.
    const counted = review.items.filter((item) => {
      const { ticked, recorded } = itemState(item, context);
      return ticked || recorded !== null;
    });
    totals = fits(review.totals, counted) ? 'match' : 'mismatch';
  }
  return {
    toAdd,
    people,
    paidMinor: sumOf(toAdd, 'PAID'),
    receivedMinor: sumOf(toAdd, 'RECEIVED'),
    counts,
    totals,
  };
}

/**
 * One cell of the review list: a group's heading, or a row and where it stands in its group. The
 * heading counts what its words name: the rows of `fix`, and the people of the others.
 */
export type ReviewEntry =
  | { kind: 'heading'; group: ReviewGroup; count: number }
  | { kind: 'row'; item: ImportItem; state: ItemState; first: boolean; last: boolean };

/** The items by group, in the sheet's order inside each; a group with none has no heading. */
export function reviewEntries(items: readonly ImportItem[], context: ReviewContext): ReviewEntry[] {
  const rows = items.map((item) => ({ item, state: itemState(item, context) }));
  return REVIEW_GROUPS.flatMap((group): ReviewEntry[] => {
    const own = rows.filter((row) => row.state.group === group);
    if (own.length === 0) return [];
    // One person for all the rows with their name, as the import saves them.
    const count =
      group === 'fix' ? own.length : new Set(own.map((row) => foldLabel(row.item.name))).size;
    return [
      { kind: 'heading', group, count },
      ...own.map((row, i) => ({
        kind: 'row' as const,
        ...row,
        first: i === 0,
        last: i === own.length - 1,
      })),
    ];
  });
}

/** The people already in Nuqta, by folded name. */
export function existingPeople(
  people: readonly { id: string; name: string }[],
): Map<string, string | null> {
  const byName = new Map<string, string | null>();
  for (const { id, name } of people) {
    const key = foldLabel(name);
    if (key !== '') byName.set(key, byName.has(key) ? null : id);
  }
  return byName;
}

/** `12550` → `"125.50"`, the text the amount field starts with. */
export function amountInputText(minor: number | null): string {
  if (minor === null) return '';
  const major = Math.floor(minor / 100);
  const cents = minor % 100;
  return cents === 0 ? String(major) : `${major}.${String(cents).padStart(2, '0')}`;
}
