// Real .xlsx files of made-up people, the ones the phone test imports too. Most are laid out as
// people write them and saved by LibreOffice: one with a title, dates, formulas and a grand total,
// one with no header row, one with a tab for each year, one with people who have no amount. One is
// Nuqta's own export with a name corrected, saved again by openpyxl.
import { readFileSync } from 'fs';
import { join } from 'path';

import {
  assignTarget,
  buildReview,
  detectColumns,
  type ImportColumn,
  summarize,
} from '@/features/sheetImport/plan';
import { firstTicks, groupTabs, peopleWithoutRows, reviewTabs } from '@/features/sheetImport/tabs';
import { workbookTables } from '@/features/sheetImport/workbookTables';
import { readXlsx } from '@/features/sheetImport/xlsxReader';

const nobody = { existing: new Map(), recorded: new Set<string>(), mode: 'add' as const };

const sheets = (name: string) =>
  readXlsx(
    new Uint8Array(readFileSync(join(__dirname, `../../fixtures/sheetImport/${name}.xlsx`))),
  );

function read(name: string, edit: (columns: ImportColumn[]) => ImportColumn[] = (c) => c) {
  const { table, people } = workbookTables(sheets(name));
  const review = buildReview(table!, edit(detectColumns(table!)), '2030-01-01');
  return {
    people,
    review,
    rows: review.items.map((i) => [i.name, i.direction, i.amountMinor, i.date]),
  };
}

it('a hand-made file: title, dates, formulas, and its grand total checked, not added', () => {
  const { review, rows } = read('handmade-total');
  expect(rows).toEqual([
    ['تجربة سامي', 'PAID', 50000, '2026-06-05'],
    ['تجربة منى', 'RECEIVED', 75000, '2026-06-05'],
    ['تجربة أسماء', 'PAID', 30000, '2026-07-12'],
    ['تجربة أسماء', 'RECEIVED', 100000, '2026-07-12'],
    ['تجربة كريم', 'PAID', null, '2030-01-01'],
  ]);
  expect(summarize(review, nobody).totals).toBe('match');
});

it('a hand-made file with no header row: the first row comes too', () => {
  const { rows } = read('handmade-no-headers', (columns) =>
    assignTarget(assignTarget(columns, 0, 'name'), 1, 'paid'),
  );
  expect(rows.map((r) => r[0])).toEqual(['تجربة هاني', 'تجربة ليلى', 'تجربة عمر']);
});

it('Nuqta’s export with a name corrected: one person, under the new name, with the details', () => {
  const { people, review } = read('nuqta-export-name-corrected');
  expect(peopleWithoutRows(people, review.items).map((p) => p.name)).toEqual(['تجربة نادر']);
  expect([...people!.values()]).toContainEqual({
    name: 'تجربة ياسمين',
    relationship: 'بنت عمي',
    phone: '010 12345678',
    notes: 'ساكنة في طنطا',
  });
});

it('a tab for each year behind a cover: both years come, each by its headers, and no total', () => {
  const { tabs } = workbookTables(sheets('handmade-tabs'));
  expect(tabs.map((t) => [t.name, t.kind, t.rows])).toEqual([
    ['2024', 'data', 3],
    ['2025', 'data', 2],
    ['ملخص', 'summary', 2],
  ]);
  const ticks = firstTicks(tabs);
  const groups = groupTabs(tabs.filter((t) => ticks.has(t.id)));
  expect(groups.map((g) => g.columns.map((c) => c.target))).toEqual([
    ['name', 'paid', 'received', 'ignore'],
    ['name', 'paid', 'received', 'date'],
  ]);
  const { items } = reviewTabs(groups, '2030-01-01');
  expect(items.map((i) => [i.name, i.direction, i.amountMinor, i.date])).toEqual([
    ['تجربة سامي', 'PAID', 50000, '2030-01-01'],
    ['تجربة منى', 'RECEIVED', 30000, '2030-01-01'],
    ['تجربة هاني', 'PAID', 100000, '2030-01-01'],
    ['تجربة سامي', 'RECEIVED', 75000, '2025-06-05'],
    ['تجربة ليلى', 'PAID', 20000, '2025-07-12'],
  ]);
});

it('a list where two people have no amount: they come as people', () => {
  const { review } = read('handmade-no-amount');
  expect(summarize(review, nobody).toAdd).toHaveLength(2);
  expect(summarize(review, nobody).people.map((i) => i.name)).toEqual([
    'تجربة سارة',
    'تجربة محمود',
  ]);
});
