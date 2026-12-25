import {
  buildExportCsv,
  type ExportPerson,
  type ExportTransaction,
  exportFileName,
} from '@/features/sheetExport/csvExport';
import { parseCsv } from '@/features/sheetImport/csv';
import { buildReview, detectColumns, itemState, toTable } from '@/features/sheetImport/plan';

const person = (id: string, name: string, extra: Partial<ExportPerson> = {}): ExportPerson => ({
  id,
  name,
  phone: null,
  relationship: null,
  notes: null,
  ...extra,
});

const tx = (
  id: string,
  personId: string,
  direction: 'PAID' | 'RECEIVED',
  amountMinor: number,
  date: string,
  extra: Partial<ExportTransaction> = {},
): ExportTransaction => ({
  id,
  person_id: personId,
  person_name: null,
  occasion_title: null,
  direction,
  amount_minor: amountMinor,
  transaction_date: date,
  note: null,
  created_at: `${date}T10:00:00.000Z`,
  ...extra,
});

const persons = [
  person('p2', 'هدى', { relationship: 'بنت خالتي', phone: '01012345678' }),
  person('p1', 'أحمد', { notes: 'جار قديم' }),
  person('p3', 'سامي'),
];
const transactions = [
  tx('t1', 'p1', 'RECEIVED', 50000, '2026-05-02', { occasion_title: 'فرحي' }),
  tx('t2', 'p1', 'PAID', 12550, '2025-01-10', { note: 'قال "مبروك"\nوبعدين مشي' }),
  tx('t3', 'p2', 'PAID', 100000, '2026-03-01'),
];

describe('buildExportCsv', () => {
  it('writes a BOM, CRLF lines, one row per transaction and the person details', () => {
    const { text, people, transactions: count } = buildExportCsv(persons, transactions, 'ar');
    expect(text.startsWith('\ufeffالاسم,دفعت,استلمت,التاريخ,المناسبة,ملاحظات,القرابة,')).toBe(true);
    expect(text.endsWith('\r\n')).toBe(true);
    expect(people).toBe(3);
    expect(count).toBe(3);

    const rows = parseCsv(text);
    expect(rows).toEqual([
      [
        'الاسم',
        'دفعت',
        'استلمت',
        'التاريخ',
        'المناسبة',
        'ملاحظات',
        'القرابة',
        'الموبايل',
        'ملاحظات عن الشخص',
      ],
      // أحمد: oldest first.
      ['أحمد', '125.50', '', '2025-01-10', '', 'قال "مبروك"\nوبعدين مشي', '', '', 'جار قديم'],
      ['أحمد', '', '500', '2026-05-02', 'فرحي', '', '', '', 'جار قديم'],
      // No transactions: one row with no amounts.
      ['سامي', '', '', '', '', '', '', '', ''],
      ['هدى', '1000', '', '2026-03-01', '', '', 'بنت خالتي', '01012345678', ''],
    ]);
  });

  it('keeps a phone number as text with a direction mark, so a sheet keeps its leading 0', () => {
    const { text } = buildExportCsv(persons, transactions, 'ar');
    expect(text).toContain(',\u200e01012345678,');
  });

  it('stops a cell from running as a formula in Excel', () => {
    const { text } = buildExportCsv([person('p', '=1+1', { notes: '@x' })], [], 'en');
    const line = text.split('\r\n')[1];
    expect(line).toBe('\u200e=1+1,,,,,,,,\u200e@x');
  });

  it('keeps a transaction whose person is no longer listed, under its joined name', () => {
    const { text, people } = buildExportCsv(
      [],
      [tx('t', 'gone', 'RECEIVED', 2000, '2026-01-01', { person_name: 'منى' })],
      'ar',
    );
    expect(people).toBe(1);
    expect(parseCsv(text)[1].slice(0, 4)).toEqual(['منى', '', '20', '2026-01-01']);
  });

  it('uses English headers in English', () => {
    const { text } = buildExportCsv([], [], 'en');
    expect(parseCsv(text)).toEqual([
      [
        'Name',
        'Paid',
        'Received',
        'Date',
        'Occasion',
        'Notes',
        'Relationship',
        'Phone',
        'Person notes',
      ],
    ]);
  });

  it.each(['ar', 'en'] as const)('is read back by the sheet import (%s)', (language) => {
    const { text } = buildExportCsv(persons, transactions, language);
    const table = toTable(parseCsv(text))!;
    const columns = detectColumns(table);
    expect(columns.map((c) => c.target)).toEqual([
      'name',
      'paid',
      'received',
      'date',
      'ignore',
      'notes',
      'ignore',
      'ignore',
      'ignore',
    ]);
    const review = buildReview(table, columns, '2030-01-01');
    expect(review.totals).toBeNull();
    const context = { existing: new Map(), recorded: new Set<string>(), mode: 'add' as const };
    expect(
      review.items.map((i) => {
        const state = itemState(i, context);
        return [
          i.name,
          i.direction,
          i.amountMinor,
          i.date,
          i.note,
          state.group === 'new' && state.ticked,
        ];
      }),
    ).toEqual([
      ['أحمد', 'PAID', 12550, '2025-01-10', 'قال "مبروك"\nوبعدين مشي', true],
      ['أحمد', 'RECEIVED', 50000, '2026-05-02', '', true],
      ['هدى', 'PAID', 100000, '2026-03-01', '', true],
    ]);
  });

  it('names the file after the day', () => {
    expect(exportFileName('2026-12-22')).toBe('nuqta-2026-12-22.csv');
  });
});
