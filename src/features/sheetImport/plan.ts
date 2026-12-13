import { normalizeForSearch } from '@/features/persons/search';
import { PERSON_NAME_MAX_LENGTH, PERSON_NOTES_MAX_LENGTH } from '@/features/persons/schemas';
import { parseAmount } from '@/lib/money';

/**
 * Sheet import, pure part: which column is which, and what each row becomes. A row is one person
 * (the name), with up to two transactions: what they paid you (استلمت → RECEIVED) and what you
 * paid them (دفعت → PAID). The net column, when there is one, is only checked against those two,
 * because the app works the balance out itself. A totals row is left out and checked against the
 * sums.
 */

export type ImportField = 'name' | 'paid' | 'received' | 'notes' | 'net';
export const IMPORT_FIELDS: readonly ImportField[] = ['name', 'paid', 'received', 'notes', 'net'];

/** Column index per field; `null` = the sheet has no such column. */
export type ColumnMapping = Record<ImportField, number | null>;

/** Default headers first (owner, 2026-12-13): الاسم، دفعت، استلمت، ملاحظات. Then variants. */
const HEADER_ALIASES: Record<ImportField, readonly string[]> = {
  name: ['الاسم', 'اسم', 'الاسماء', 'اسماء', 'name', 'names', 'person'],
  paid: ['دفعت', 'المدفوع', 'مدفوع', 'نقطة برة', 'نقطة برا', 'paid', 'given', 'gave'],
  received: ['استلمت', 'المستلم', 'مستلم', 'دين علينا', 'received', 'got'],
  notes: ['ملاحظات', 'ملاحظة', 'ملحوظة', 'ملحوظات', 'notes', 'note', 'comments'],
  net: ['الصافي', 'صافي', 'الرصيد', 'رصيد', 'net', 'balance'],
};

const TOTAL_LABELS = [
  'الاجمالي',
  'اجمالي',
  'الاجماليات',
  'المجموع',
  'مجموع',
  'total',
  'totals',
  'grand total',
  'sum',
];

/** Header or name folded for comparing: Arabic letter forms, case, spaces and punctuation. */
export function foldLabel(text: string): string {
  return normalizeForSearch(text).replace(/[\s._\-:()/\\*#]+/g, '');
}

const ALIAS_INDEX = new Map<string, ImportField>(
  IMPORT_FIELDS.flatMap((field) =>
    HEADER_ALIASES[field].map((a) => [foldLabel(a), field] as const),
  ),
);
const TOTALS = new Set(TOTAL_LABELS.map(foldLabel));

export interface SheetTable {
  headers: string[];
  /** Data rows, each with its line number in the file (1 = header line). */
  rows: { line: number; cells: string[] }[];
}

/** First non-empty row = headers; empty rows are dropped. `null` when nothing is left. */
export function toTable(cells: string[][]): SheetTable | null {
  const lines = cells
    .map((row, i) => ({ line: i + 1, cells: row }))
    .filter((r) => r.cells.some((c) => c.trim() !== ''));
  if (lines.length === 0) return null;
  const [head, ...rows] = lines;
  return { headers: head.cells.map((h) => h.trim()), rows };
}

/** Each field's column by its header; a header is used once, the first match wins. */
export function guessMapping(headers: readonly string[]): ColumnMapping {
  const mapping: ColumnMapping = { name: null, paid: null, received: null, notes: null, net: null };
  headers.forEach((header, index) => {
    const field = ALIAS_INDEX.get(foldLabel(header));
    if (field && mapping[field] === null) mapping[field] = index;
  });
  return mapping;
}

/** The mapping can be imported: a name column and at least one amount column. */
export function mappingIsComplete(mapping: ColumnMapping): boolean {
  return mapping.name !== null && (mapping.paid !== null || mapping.received !== null);
}

/** Every default header was found, so nothing needs asking. */
export function mappingIsDefault(mapping: ColumnMapping): boolean {
  return mapping.name !== null && mapping.paid !== null && mapping.received !== null;
}

export type RowIssue =
  'noName' | 'nameTooLong' | 'badPaid' | 'badReceived' | 'notesTooLong' | 'ambiguousName';

export interface ExistingPerson {
  id: string;
  name: string;
  notes: string | null;
}

export interface PlannedRow {
  line: number;
  name: string;
  paidMinor: number;
  receivedMinor: number;
  notes: string | null;
  /** The person this row goes to: an existing one, or the first row of a new name. */
  target: { kind: 'existing'; id: string } | { kind: 'new'; key: string };
  /** Left out of the import, with why. */
  issue: RowIssue | null;
  /** The sheet's net differs from received − paid (a warning, the row still imports). */
  netMismatch: boolean;
}

export interface ImportPlan {
  rows: PlannedRow[];
  /** New people (distinct names), and existing people that get transactions or notes. */
  newPersons: number;
  existingPersons: number;
  transactions: number;
  paidMinor: bigint;
  receivedMinor: bigint;
  issues: number;
  /** The sheet's totals row compared with the sums of the imported rows. */
  totals: 'match' | 'mismatch' | 'none';
  /** Final notes per person: new ones by key, existing ones by id (only when they change). */
  notes: Map<string, string>;
}

type Amount = { ok: true; minor: number } | { ok: false };

/** A cell as an amount: blank and zero are 0; currency words and a sign around it are ignored. */
export function readAmount(cell: string, { signed = false } = {}): Amount {
  let s = cell.replace(/ج\.?\s*م\.?|جنيه|جنية|EGP|LE|L\.E\.?|£/gi, '').replace(/[\s ‎‏⁦-⁩]/g, '');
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
  if (negative && !signed) return { ok: false };
  if (/^[0٠۰]+([.,٫][0٠۰]*)?$/.test(s)) return { ok: true, minor: 0 };
  const parsed = parseAmount(s);
  if (!parsed.ok) return { ok: false };
  return { ok: true, minor: negative ? -parsed.minor : parsed.minor };
}

const cellAt = (cells: readonly string[], index: number | null) =>
  index === null ? '' : (cells[index] ?? '').trim();

/** Notes after adding `extra`: unchanged when it is already one of the lines, else on a new line. */
export function mergeNotes(current: string | null, extra: string): string {
  if (!current) return extra;
  if (current.split('\n').some((line) => line.trim() === extra)) return current;
  return `${current}\n${extra}`;
}

export function buildPlan(
  table: SheetTable,
  mapping: ColumnMapping,
  existing: readonly ExistingPerson[],
): ImportPlan {
  const byName = new Map<string, ExistingPerson[]>();
  for (const p of existing) {
    const key = foldLabel(p.name);
    byName.set(key, [...(byName.get(key) ?? []), p]);
  }

  const rows: PlannedRow[] = [];
  let totalsRow: { paid: Amount; received: Amount } | null = null;
  const notes = new Map<string, string>();
  const newKeys = new Set<string>();
  const touchedExisting = new Set<string>();

  for (const { line, cells } of table.rows) {
    const name = cellAt(cells, mapping.name).replace(/\s+/g, ' ');
    const paid = readAmount(cellAt(cells, mapping.paid));
    const received = readAmount(cellAt(cells, mapping.received));
    const noteText = cellAt(cells, mapping.notes) || null;
    const key = foldLabel(name);

    if (TOTALS.has(key)) {
      totalsRow = { paid, received };
      continue;
    }
    const amounts = (paid.ok ? paid.minor : 0) + (received.ok ? received.minor : 0);
    if (name === '' && amounts === 0 && paid.ok && received.ok && !noteText) continue;

    const matches = byName.get(key) ?? [];
    const target: PlannedRow['target'] =
      matches.length === 1 ? { kind: 'existing', id: matches[0].id } : { kind: 'new', key };

    let issue: RowIssue | null = null;
    if (name === '') issue = 'noName';
    else if (name.length > PERSON_NAME_MAX_LENGTH) issue = 'nameTooLong';
    else if (matches.length > 1) issue = 'ambiguousName';
    else if (!paid.ok) issue = 'badPaid';
    else if (!received.ok) issue = 'badReceived';

    let netMismatch = false;
    const netCell = cellAt(cells, mapping.net);
    if (issue === null && netCell !== '') {
      // A net the app can't read can't be checked, so it is shown as a mismatch too.
      const net = readAmount(netCell, { signed: true });
      const expected = (received.ok ? received.minor : 0) - (paid.ok ? paid.minor : 0);
      netMismatch = !net.ok || net.minor !== expected;
    }

    if (issue === null && noteText) {
      const noteKey = target.kind === 'existing' ? target.id : `new:${target.key}`;
      const base =
        notes.get(noteKey) ?? (target.kind === 'existing' ? (matches[0].notes ?? null) : null);
      const merged = mergeNotes(base, noteText);
      if (merged.length > PERSON_NOTES_MAX_LENGTH) issue = 'notesTooLong';
      else if (merged !== base) notes.set(noteKey, merged);
    }

    rows.push({
      line,
      name,
      paidMinor: paid.ok ? paid.minor : 0,
      receivedMinor: received.ok ? received.minor : 0,
      notes: noteText,
      target,
      issue,
      netMismatch,
    });
  }

  let transactions = 0;
  let paidMinor = 0n;
  let receivedMinor = 0n;
  let issues = 0;
  for (const row of rows) {
    if (row.issue) {
      issues++;
      continue;
    }
    if (row.target.kind === 'new') newKeys.add(row.target.key);
    transactions += (row.paidMinor > 0 ? 1 : 0) + (row.receivedMinor > 0 ? 1 : 0);
    paidMinor += BigInt(row.paidMinor);
    receivedMinor += BigInt(row.receivedMinor);
    if (row.target.kind === 'existing') {
      const changesNotes = notes.has(row.target.id);
      if (row.paidMinor > 0 || row.receivedMinor > 0 || changesNotes) {
        touchedExisting.add(row.target.id);
      }
    }
  }

  let totals: ImportPlan['totals'] = 'none';
  if (totalsRow) {
    const fits = (cell: Amount, sum: bigint, mapped: boolean) =>
      !mapped || (cell.ok && BigInt(cell.minor) === sum);
    totals =
      fits(totalsRow.paid, paidMinor, mapping.paid !== null) &&
      fits(totalsRow.received, receivedMinor, mapping.received !== null)
        ? 'match'
        : 'mismatch';
  }

  return {
    rows,
    newPersons: newKeys.size,
    existingPersons: touchedExisting.size,
    transactions,
    paidMinor,
    receivedMinor,
    issues,
    totals,
    notes,
  };
}
