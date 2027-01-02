// Real .xlsx files of made-up people, the ones the phone test imports too. Two are laid out as people
// write them and saved by LibreOffice: one with a title, dates, formulas and a grand total, one with
// no header row. The third is Nuqta's own export with a name corrected, saved again by openpyxl.
import { readFileSync } from 'fs';
import { join } from 'path';

import {
  assignTarget,
  buildReview,
  detectColumns,
  type ImportColumn,
  summarize,
} from '@/features/sheetImport/plan';
import { peopleWithoutRows, workbookTables } from '@/features/sheetImport/workbookTables';
import { readXlsx } from '@/features/sheetImport/xlsxReader';

const nobody = { existing: new Map(), recorded: new Set<string>(), mode: 'add' as const };

function read(name: string, edit: (columns: ImportColumn[]) => ImportColumn[] = (c) => c) {
  const bytes = new Uint8Array(
    readFileSync(join(__dirname, `../../fixtures/sheetImport/${name}.xlsx`)),
  );
  const { table, people } = workbookTables(readXlsx(bytes));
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
  expect(peopleWithoutRows(people, review.items, new Map()).map((p) => p.name)).toEqual([
    'تجربة نادر',
  ]);
  expect([...people!.values()]).toContainEqual({
    name: 'تجربة ياسمين',
    relationship: 'بنت عمي',
    phone: '010 12345678',
    notes: 'ساكنة في طنطا',
  });
});
