import { parseCsv } from '@/features/sheetImport/csv';
import {
  amountInputText,
  assignTarget,
  buildReview,
  columnCounts,
  columnsReady,
  customNameTaken,
  detectColumns,
  existingPeople,
  type ImportColumn,
  itemIssue,
  itemState,
  moveColumn,
  parseSheetDate,
  readAmount,
  recordedKey,
  resultRows,
  type ReviewContext,
  reviewEntries,
  summarize,
  takenTargets,
  toTable,
} from '@/features/sheetImport/plan';

const TODAY = '2026-12-14';
/** An empty Nuqta. */
const nobody: ReviewContext = { existing: new Map(), recorded: new Set(), mode: 'add' };
const table = (csv: string) => toTable(parseCsv(csv))!;
const review = (csv: string, edit?: (cols: ImportColumn[]) => ImportColumn[]) => {
  const t = table(csv);
  const cols = detectColumns(t);
  return buildReview(t, edit ? edit(cols) : cols, TODAY);
};

describe('detectColumns', () => {
  it('keeps the file order, matches the default headers and ignores the rest', () => {
    const cols = detectColumns(
      table('ملاحظات,استلمت,الاسم,دفعت,عمود\nفرح,100,سامي,50,x\nالاجمالي,100,,50,'),
    );
    expect(cols.map((c) => [c.header, c.target])).toEqual([
      ['ملاحظات', 'notes'],
      ['استلمت', 'received'],
      ['الاسم', 'name'],
      ['دفعت', 'paid'],
      ['عمود', 'ignore'],
    ]);
    expect(cols.map((c) => c.type)).toEqual(['text', 'number', 'text', 'number', 'text']);
  });

  it('detects date columns and gives a meaning to the first matching column only', () => {
    const cols = detectColumns(table('الاسم,التاريخ,اسم\nسامي,05/11/2026,x'));
    expect(cols.map((c) => [c.target, c.type])).toEqual([
      ['name', 'text'],
      ['date', 'date'],
      ['ignore', 'text'],
    ]);
  });
});

describe('column choices', () => {
  const cols = detectColumns(table('الاسم,دفعت,س,ص\nسامي,1,a,b'));

  it('greys out meanings another column has', () => {
    expect([...takenTargets(cols, 2)].sort()).toEqual(['name', 'paid']);
    expect(takenTargets(cols, 0).has('name')).toBe(false);
  });

  it('moves a meaning to the new column and frees the old one', () => {
    const next = assignTarget(cols, 2, 'paid');
    expect(next.map((c) => c.target)).toEqual(['name', 'ignore', 'paid', 'ignore']);
  });

  it('blocks a typed name another column already uses', () => {
    expect(customNameTaken(cols, 2, 'دفعت')).toBe(true);
    expect(customNameTaken(cols, 2, ' ص ')).toBe(true);
    expect(customNameTaken(cols, 2, 'س')).toBe(false);
    const typed = assignTarget(cols, 2, 'custom', 'المناسبة');
    expect(customNameTaken(typed, 3, 'المناسبه')).toBe(true);
  });

  it('needs a name column and at least one money column', () => {
    expect(columnsReady(cols)).toBe(true);
    expect(columnsReady(assignTarget(cols, 1, 'ignore'))).toBe(false);
    expect(columnsReady(assignTarget(cols, 0, 'ignore'))).toBe(false);
    expect(columnCounts(cols)).toEqual({ mapped: 2, ignored: 2 });
  });

  it('reorders the columns', () => {
    expect(moveColumn(cols, 3, 0).map((c) => c.index)).toEqual([3, 0, 1, 2]);
    expect(moveColumn(cols, 0, 2).map((c) => c.index)).toEqual([1, 2, 0, 3]);
  });
});

describe('readAmount', () => {
  it.each([
    ['', 0],
    ['0', 0],
    ['1,500', 150000],
    ['١٢٠٠', 120000],
    ['250 ج.م', 25000],
    ['EGP 1 000', 100000],
    ['12.5', 1250],
  ])('%s → %d', (cell, minor) => {
    expect(readAmount(cell)).toEqual({ ok: true, minor });
  });

  it('refuses text and negative amounts', () => {
    expect(readAmount('abc')).toEqual({ ok: false, negative: false });
    expect(readAmount('-100')).toEqual({ ok: false, negative: true });
    expect(readAmount('(100)')).toEqual({ ok: false, negative: true });
  });
});

describe('parseSheetDate', () => {
  it.each([
    ['05/11/2026', '2026-11-05'],
    ['5-1-2026', '2026-01-05'],
    ['2026-11-05', '2026-11-05'],
    ['٠٥/١١/٢٠٢٦', '2026-11-05'],
  ])('%s → %s', (cell, iso) => {
    expect(parseSheetDate(cell)).toBe(iso);
  });

  it.each(['31/02/2026', 'yesterday', '11/2026', ''])('refuses %s', (cell) => {
    expect(parseSheetDate(cell)).toBeNull();
  });
});

describe('buildReview', () => {
  it('gives one item per amount, a name with none as a settled one, and no totals row', () => {
    const r = review('الاسم,دفعت,استلمت,ملاحظات\nسامي,500,250,فرح\nهدى,,0,\nالاجمالي,500,250,');
    expect(r.items.map((i) => [i.name, i.direction, i.amountMinor, i.note, i.date])).toEqual([
      ['سامي', 'PAID', 50000, 'فرح', TODAY],
      ['سامي', 'RECEIVED', 25000, 'فرح', TODAY],
      ['هدى', 'PAID', null, '', TODAY],
    ]);
    expect(r.items.map((i) => i.settled ?? false)).toEqual([false, false, true]);
    expect(r.totals).toEqual({ paidMinor: 50000n, receivedMinor: 25000n });
  });

  it('follows the column order for the amounts and the notes', () => {
    const r = review('الاسم,دفعت,س,استلمت,ملاحظات\nسامي,1,x,2,y', (cols) =>
      moveColumn(assignTarget(cols, 2, 'custom', 'المناسبة'), 3, 1),
    );
    expect(r.items.map((i) => i.direction)).toEqual(['RECEIVED', 'PAID']);
    expect(r.items[0].note).toBe('المناسبة: x\ny');
  });

  it('takes the row date from the date column, or today when the cell is blank', () => {
    const r = review('الاسم,دفعت,التاريخ\nسامي,1,2026-03-04\nهدى,1,');
    expect(r.items.map((i) => [i.date, itemIssue(i)])).toEqual([
      ['2026-03-04', null],
      [TODAY, null],
    ]);
  });

  it('flags a date cell it cannot read instead of using today silently', () => {
    const r = review('الاسم,دفعت,التاريخ\nهدى,1,بكرة\nسامي,1,45123');
    expect(r.items.map((i) => [itemIssue(i), itemState(i, nobody).ticked])).toEqual([
      ['badDate', false],
      ['badDate', false],
    ]);
    expect(itemIssue({ ...r.items[0], dateProblem: false })).toBeNull();
  });

  it('drops invisible characters from names', () => {
    const r = review('الاسم,دفعت\nسامي\u200f,1\n\u200b,2');
    expect(r.items.map((i) => [i.name, itemIssue(i)])).toEqual([
      ['سامي', null],
      ['', 'noName'],
    ]);
  });

  it('flags negative or unreadable amounts and leaves them unchecked', () => {
    const r = review('الاسم,دفعت,استلمت\nسامي,-100,abc\n,50,');
    expect(r.items.map((i) => [itemIssue(i), itemState(i, nobody).ticked])).toEqual([
      ['negativeAmount', false],
      ['badAmount', false],
      ['noName', false],
    ]);
  });
});

describe('summarize', () => {
  const csv = 'الاسم,دفعت,استلمت\nسامي,500,\nهدى,,1000\nهدى,200,\nليلى,x,\nالاجمالي,700,1000';

  it('adds to the people who are there, or to new ones with the same name', () => {
    const existing = existingPeople([{ id: 'h', name: 'هدي' }]);
    for (const mode of ['add', 'create'] as const) {
      const s = summarize(review(csv), { ...nobody, existing, mode });
      expect(s.toAdd.map((i) => i.name)).toEqual(['سامي', 'هدى', 'هدى']);
      expect(s).toMatchObject({
        paidMinor: 70000n,
        receivedMinor: 100000n,
        counts: { all: 4, PAID: 3, RECEIVED: 1 },
        totals: 'match',
      });
    }
  });

  it('does not call an unreadable total a match, and reads totals past the row limit', () => {
    const bad = review('الاسم,دفعت,استلمت\nسامي,500,\nالاجمالي,500,كتير');
    expect(bad.totals).toEqual({ paidMinor: 50000n, receivedMinor: 'unreadable' });
    expect(summarize(bad, nobody).totals).toBe('mismatch');

    const big = review('الاسم,دفعت\nسامي,"9,000,000"\nهدى,"9,000,000"\nالاجمالي,"18,000,000"');
    expect(big.totals?.paidMinor).toBe(1_800_000_000n);
    expect(summarize(big, nobody).totals).toBe('match');
  });

  it('leaves unchecked items out of the totals', () => {
    const r = review(csv);
    r.items[0].included = false;
    const s = summarize(r, nobody);
    expect(s.paidMinor).toBe(20000n);
    expect(resultRows(r, nobody).map((x) => x.outcome)).toEqual([
      'skipped',
      'added',
      'added',
      'failed',
    ]);
  });
});

// Zaki, Dec 25: the review in groups, and a transaction that is already in Nuqta.
describe('the groups and the repeats', () => {
  const csv =
    'الاسم,دفعت,التاريخ\nمنى,10,2026-01-05\nهدى,20,2026-01-05\nهدى,20,2026-01-06\nسامي,x,\nعلي,5,\nمنى,10,2026-01-05';
  const known: ReviewContext = {
    existing: existingPeople([
      { id: 'h', name: 'هدي' },
      { id: 'a1', name: 'علي' },
      { id: 'a2', name: 'على' },
    ]),
    recorded: new Set([recordedKey('h', 'PAID', 2000, '2026-01-05')]),
    mode: 'add',
  };
  const lines = (context: ReviewContext, items = review(csv).items) =>
    reviewEntries(items, context).map((e) =>
      e.kind === 'heading'
        ? `${e.group} ${e.count}`
        : [
            e.item.name,
            e.state.ticked ? '✓' : '-',
            e.state.issue ?? '',
            e.state.sharedName ? 'shared' : '',
            e.state.recorded ? 'recorded' : '',
          ]
            .join(' ')
            .trim()
            .replace(/ +/g, ' '),
    );

  it('what needs fixing, then the people who are there, then the new ones', () => {
    expect(lines(known)).toEqual([
      'fix 1',
      'سامي - badAmount',
      // Two of هدى's rows and one of علي's: two people (Zaki, Jan 1).
      'existing 2',
      'هدى - recorded',
      'هدى ✓',
      'علي - shared',
      // Both of منى's rows are one person to add.
      'new 1',
      // The same row twice in the sheet is not a repeat of anything in Nuqta.
      'منى ✓',
      'منى ✓',
    ]);
    expect(lines(nobody)[0]).toBe('fix 1');
    expect(lines(nobody)).toHaveLength(8);
  });

  // Rows to fix are counted as rows; people are counted as the import saves them, however the name
  // is spelt from row to row.
  it('counts people, not rows, and one person for one name spelt two ways', () => {
    const { items } = review('الاسم,دفعت\nأحمد,10\nاحمد,20\nمنى,30\nأحمد,40\nسامي,x\nسامي,y');
    const headings = lines(nobody, items).filter((l) => /^(fix|existing|new) \d+$/.test(l));
    expect(headings).toEqual(['fix 2', 'new 2']);
  });

  it('as new people nothing is a repeat, and nobody is unclear', () => {
    expect(lines({ ...known, mode: 'create' }).slice(2, 6)).toEqual([
      'existing 2',
      'هدى ✓',
      'هدى ✓',
      'علي ✓',
    ]);
  });

  // Zaki, Dec 25: a row with no date takes the day of the import, which says nothing about it.
  it('a row the sheet gives no date is compared without one', () => {
    const recorded = new Set(
      ['2026-01-05', null].map((date) => recordedKey('h', 'PAID', 2000, date)),
    );
    const context = { ...known, recorded };
    const [blank, dated, unread] = review(
      'الاسم,دفعت,التاريخ\nهدى,20,\nهدى,20,2026-01-06\nهدى,20,بكرة',
    ).items;
    expect(itemState(blank, context)).toMatchObject({ recorded: 'amount', ticked: false });
    expect(itemState(dated, context)).toMatchObject({ recorded: null, ticked: true });
    // A day picked by hand counts, for a blank cell and for one that could not be read.
    expect(itemState({ ...blank, dateAssumed: false }, context).recorded).toBeNull();
    expect(itemState({ ...unread, dateProblem: false }, context).recorded).toBeNull();
    expect(itemState({ ...blank, dateAssumed: false, date: '2026-01-05' }, context).recorded).toBe(
      'same',
    );
    expect(itemState({ ...blank, amountMinor: 2100 }, context).recorded).toBeNull();
    // No date column at all.
    const [bare] = review('الاسم,دفعت\nهدى,20').items;
    expect(itemState(bare, context).recorded).toBe('amount');
  });

  it('the user’s own tick wins, and an edit judges the row again', () => {
    const [, huda, , sami] = review(csv).items;
    expect(itemState({ ...huda, included: true }, known)).toMatchObject({
      ticked: true,
      recorded: 'same',
    });
    expect(itemState({ ...huda, amountMinor: 2100 }, known)).toMatchObject({
      ticked: true,
      recorded: null,
    });
    expect(itemState({ ...huda, direction: 'RECEIVED' }, known).recorded).toBeNull();
    expect(itemState({ ...huda, name: 'كريم' }, known)).toMatchObject({
      group: 'new',
      ticked: true,
    });
    expect(
      itemState({ ...sami, amountMinor: 100, name: 'هدى', included: false }, known),
    ).toMatchObject({ group: 'existing', ticked: false });
  });
});

it('writes minor units back as the amount field text', () => {
  expect(amountInputText(12550)).toBe('125.50');
  expect(amountInputText(100)).toBe('1');
  expect(amountInputText(null)).toBe('');
});

// Audit Dec 24, #31.
describe('what the sheet can get wrong without anyone noticing', () => {
  it('another currency is not an amount of pounds', () => {
    expect(readAmount('$100').ok).toBe(false);
    expect(readAmount('100 USD').ok).toBe(false);
    expect(readAmount('E£100')).toEqual(readAmount('£100'));
    expect(readAmount('E£100')).toEqual({ ok: true, minor: 10000 });
    expect(readAmount('100 ج.م')).toEqual({ ok: true, minor: 10000 });
    const [item] = review('الاسم,دفعت\nسامي,$100').items;
    expect(itemIssue(item)).toBe('badAmount');
    expect(itemState(item, nobody).ticked).toBe(false);
  });

  it('finds the headers under a title and a blank line, and keeps the line numbers', () => {
    const t = table('نقطة فرح أحمد,,\n,,\nالاسم,دفعت,استلمت\nسامي,50,');
    expect(t.headers).toEqual(['الاسم', 'دفعت', 'استلمت']);
    expect(t.rows).toEqual([{ line: 4, cells: ['سامي', '50', ''] }]);
  });

  it('unknown headers still come from the first row', () => {
    expect(table('س,ص\nسامي,50').headers).toEqual(['س', 'ص']);
  });
});

// Spec 015, findings 2 and 5 (Zaki, Jan 2).
describe('a sheet with no header row', () => {
  const mapped = (csv: string) => {
    const t = table(csv);
    const cols = assignTarget(assignTarget(detectColumns(t), 0, 'name'), 1, 'paid');
    return buildReview(t, cols, TODAY).items.map((i) => [i.line, i.name, i.amountMinor]);
  };

  it('keeps its first row as data, and shows that row’s values to tell the columns apart', () => {
    const csv = 'سامي,500,فرح\nمنى,٣٠٠,';
    expect(table(csv).headers).toEqual(['سامي', '500', 'فرح']);
    expect(detectColumns(table(csv)).map((c) => c.type)).toEqual(['text', 'number', 'text']);
    expect(mapped(csv)).toEqual([
      [1, 'سامي', 50000],
      [2, 'منى', 30000],
    ]);
  });

  it('one row is enough, and a date or a word of money beside the amount is fine', () => {
    expect(mapped('سامي,500 جنيه')).toEqual([[1, 'سامي', 50000]]);
    expect(mapped('سامي,,05/06/2026\nمنى,300,')).toEqual([
      [1, 'سامي', null],
      [2, 'منى', 30000],
    ]);
  });

  it('a title above it starts unticked, and every column can still be reached', () => {
    const csv = 'نقطة فرح أحمد\nسامي,500\nمنى,300,جارتنا';
    expect(table(csv).headers).toEqual(['سامي', '500', '']);
    expect(mapped(csv)).toEqual([
      [1, 'نقطة فرح أحمد', null],
      [2, 'سامي', 50000],
      [3, 'منى', 30000],
    ]);
    const cols = assignTarget(assignTarget(detectColumns(table(csv)), 0, 'name'), 1, 'paid');
    const { items } = buildReview(table(csv), cols, TODAY);
    expect(items.map((i) => itemState(i, nobody).ticked)).toEqual([false, true, true]);
    expect(itemState({ ...items[0], included: true }, nobody).ticked).toBe(true);
  });

  it('a word like "paid" among the values does not make a row the headers', () => {
    const csv = 'سامي,500,دفعت\nمنى,300,استلمت';
    expect(mapped(csv)).toHaveLength(2);
    expect(detectColumns(table(csv)).map((c) => c.target)).toEqual(['ignore', 'ignore', 'ignore']);
  });

  it('Asmaa is a person, though her name is also the word for "names"', () => {
    expect(mapped('سامي,500\nأسماء,300')).toHaveLength(2);
    expect(mapped('أسماء,500\nمنى,300')).toHaveLength(2);
    const rows = review('المعزوم,دفعت\nسامي,500\nأسماء,300', (cols) =>
      assignTarget(cols, 0, 'name'),
    ).items;
    expect(rows.map((i) => i.name)).toEqual(['سامي', 'أسماء']);
    expect(table('أسماء,دفعت\nسامي,500').headers).toEqual(['أسماء', 'دفعت']);
  });

  it('unknown headers are still headers, also under a title', () => {
    expect(table('نقطة فرح أحمد,\nالمعزوم,القيمة\nسامي,50')).toEqual({
      headers: ['المعزوم', 'القيمة'],
      rows: [{ line: 3, cells: ['سامي', '50'] }],
    });
    expect(table('فرح أحمد,2026\nالاسم,القيمة\nسامي,50').headers).toEqual(['الاسم', 'القيمة']);
  });
});

describe('the totals row', () => {
  it.each([
    'المجموع الكلي',
    'الإجمالي الكلى:',
    'إجمالي عام',
    'إجمالي ٢٠٢٥',
    'مجموع النقطة',
    'Grand Total',
    'TOTAL - 2025',
    'Sub-total',
  ])('%s is left out and checked against', (label) => {
    const data = review(`الاسم,دفعت\nسامي,500\nمنى,300\n${label},800`);
    expect(data.items.map((i) => i.name)).toEqual(['سامي', 'منى']);
    expect(data.totals).toEqual({ paidMinor: 80000n, receivedMinor: null });
  });

  it.each(['مجموع الشلة', 'مجموعة الشغل', 'إجمالي أحمد', 'عام', 'Summer', 'Total Mohamed'])(
    '%s may be somebody, so it stays for the user to judge',
    (name) => {
      expect(review(`الاسم,دفعت\n${name},800`).items.map((i) => i.name)).toEqual([name]);
    },
  );
});
