// Spec 015, findings 1 to 16: what a sheet could get wrong without anyone noticing. The ones that
// need the screen are in `tests/integration/settings/sheet-import-screen.test.tsx`.
import { strToU8, zipSync } from 'fflate';

import { parseCsv } from '@/features/sheetImport/csv';
import {
  assignTarget,
  buildReview,
  detectColumns,
  itemIssue,
  type ImportItem,
  itemState,
  readAmount,
  recordedKey,
  type ReviewContext,
  summarize,
  toTable,
} from '@/features/sheetImport/plan';
import { firstTicks, groupTabs, reviewTabs, settledPeople } from '@/features/sheetImport/tabs';
import { workbookTables } from '@/features/sheetImport/workbookTables';
import { readXlsx, unescapeXml } from '@/features/sheetImport/xlsxReader';

const TODAY = '2026-12-14';
const nobody: ReviewContext = { existing: new Map(), recorded: new Set(), mode: 'add' };
const table = (csv: string) => toTable(parseCsv(csv))!;
const review = (csv: string) => {
  const t = table(csv);
  return buildReview(t, detectColumns(t), TODAY);
};
const sheet = (name: string, csv: string) => ({ name, rows: parseCsv(csv) });

/** A workbook of one tab: numbers with the format given for their column, and text. */
function book(rows: (string | number)[][], formats: (string | number)[] = [], workbookPr = '') {
  const xml = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  // A number is one of Excel's own format ids, with no code in the file.
  const ids = formats.map((f, i) => (typeof f === 'number' ? f : 170 + i));
  const cells = (row: (string | number)[], r: number) =>
    row
      .map((v, c) => {
        const ref = `${String.fromCharCode(65 + c)}${r + 1}`;
        return typeof v === 'number'
          ? `<c r="${ref}" s="${c < formats.length ? c + 1 : 0}"><v>${v}</v></c>`
          : `<c r="${ref}" t="inlineStr"><is><t>${xml(v)}</t></is></c>`;
      })
      .join('');
  return readXlsx(
    zipSync({
      'xl/workbook.xml': strToU8(
        `<workbook>${workbookPr}<sheets><sheet name="s" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      ),
      'xl/styles.xml': strToU8(
        `<styleSheet><numFmts>${formats
          .map((f, i) =>
            typeof f === 'number' ? '' : `<numFmt numFmtId="${ids[i]}" formatCode="${xml(f)}"/>`,
          )
          .join('')}</numFmts><cellXfs><xf numFmtId="0"/>${ids
          .map((id) => `<xf numFmtId="${id}"/>`)
          .join('')}</cellXfs></styleSheet>`,
      ),
      'xl/worksheets/sheet1.xml': strToU8(
        `<worksheet><sheetData>${rows
          .map((row, r) => `<row r="${r + 1}">${cells(row, r)}</row>`)
          .join('')}</sheetData></worksheet>`,
      ),
    }),
  );
}

describe('finding 1: a date that can’t be read', () => {
  it('is still there once the amount beside it is fixed', () => {
    const [item] = review('الاسم,دفعت,التاريخ\nسامي,abc,بكرة').items;
    expect(itemIssue(item)).toBe('badAmount');
    expect(itemIssue({ ...item, amountMinor: 100, amountProblem: null })).toBe('badDate');
  });

  it('is kept for a person with no amount, who waits for it only once they have one', () => {
    const [item] = review('الاسم,دفعت,التاريخ\nسامي,,بكرة').items;
    expect(itemState(item, nobody)).toMatchObject({ issue: null, ticked: true });
    expect(itemIssue({ ...item, settled: undefined, amountMinor: 100 })).toBe('badDate');
  });
});

describe('finding 2: an amount Excel shows in another currency', () => {
  const amount = (format: string | number, value = 100) => {
    const [{ rows }] = book(
      [
        ['الاسم', 'دفعت'],
        ['سامي', value],
      ],
      ['General', format],
    );
    return readAmount(rows[1][1]);
  };

  it.each([
    '"$"#,##0.00',
    '[$$-409]#,##0.00',
    '[$€-2]\\ #,##0.00',
    '_-* #,##0.00\\ "€"_-;\\-* #,##0.00\\ "€"_-;_-* "-"??\\ "€"_-;_-@_-',
    '[$SAR] #,##0',
    '#,##0\\ "ر.س"',
    '€#,##0',
    '[$£-809]#,##0',
    44,
  ])('%s is refused, like the same typed as text', (format) => {
    expect(amount(format).ok).toBe(false);
    expect(amount(format, 0)).toEqual({ ok: true, minor: 0 });
  });

  it.each([
    'General',
    '#,##0.00',
    '0.00_);[Red](0.00)',
    '[Red]#,##0;[Blue]-#,##0',
    '_-* #,##0.00_-;_-* "-"??_-;_-@_-',
    '[$ج.م.\u200f-C01]\\ #,##0.00',
    '#,##0\\ "جنيه"',
    '[$EGP] #,##0',
    '[$E£-C09]#,##0',
    43,
  ])('%s is an amount of pounds', (format) => {
    expect(amount(format)).toEqual({ ok: true, minor: 10000 });
  });
});

it('a lone £ is not the Egyptian pound, and E£ is', () => {
  expect(readAmount('£100').ok).toBe(false);
  expect(readAmount('100 £').ok).toBe(false);
  expect(readAmount('E£100')).toEqual({ ok: true, minor: 10000 });
  expect(itemIssue(review('الاسم,دفعت\nسامي,£100').items[0])).toBe('badAmount');
});

describe('finding 5: a hand-made tab with a header of Nuqta’s People tab', () => {
  it.each([
    'الاسم,إجمالي استلمت\nسامي,500',
    'Name,Total received\nSami,500',
    'الاسم,عدد المعاملات\nسامي,5',
    'Name,Transactions\nSami,500',
    'الاسم,عدد المعاملات,إجمالي استلمت,إجمالي دفعت\nسامي,2,500,100',
  ])('is listed, and nobody comes from it by themselves: %s', (csv) => {
    const alone = workbookTables([sheet('شيت', csv)]);
    expect(alone.tabs).toHaveLength(1);
    expect(alone.people).toBeNull();
    const beside = workbookTables([sheet('2024', 'الاسم,دفعت\nمنى,300'), sheet('شيت', csv)]);
    expect(beside.tabs.map((t) => t.name)).toEqual(['2024', 'شيت']);
    expect(beside.people).toBeNull();
  });
});

describe('finding 7: one odd cell', () => {
  it('a number too big to be a day stays a number, and the rest of the file is read', () => {
    const [{ rows }] = book(
      [
        ['الاسم', 'الموبايل', 'دفعت'],
        ['سامي', 201012345678, 500],
        ['منى', -5, 300],
      ],
      ['General', 'dd/mm/yyyy'],
    );
    expect(rows.slice(1)).toEqual([
      ['سامي', '201012345678', '500'],
      ['منى', '-5', '300'],
    ]);
  });

  it('a character code that doesn’t exist is left as written', () => {
    expect(unescapeXml('أ&#x110000;ب')).toBe('أ&#x110000;ب');
  });
});

describe('finding 8: headers that are only years', () => {
  it('are headers, not a person with 2,024 pounds', () => {
    const t = table('الشخص,2024,٢٠٢٥\nسامي,500,300');
    expect(t.headers).toEqual(['الشخص', '2024', '٢٠٢٥']);
    expect(t.headerless).toBeUndefined();
    const columns = assignTarget(assignTarget(detectColumns(t), 0, 'name'), 1, 'paid');
    expect(buildReview(t, columns, TODAY).items.map((i) => [i.name, i.amountMinor])).toEqual([
      ['سامي', 50000],
    ]);
    expect(table('نقطة العيلة,,\nالشخص,2025,2024\nسامي,1,2').headers[0]).toBe('الشخص');
  });

  it.each(['سامي,2000,2050\nمنى,1,2', 'سامي,2024\nمنى,1', 'سامي,500,501\nمنى,1,2'])(
    'amounts that could be years are still a row: %s',
    (csv) => {
      expect(table(csv).headerless).toBe(true);
      expect(table(csv).rows).toHaveLength(2);
    },
  );
});

describe('finding 12: the sheet’s own total', () => {
  const totals = (csv: string, context = nobody) => summarize(review(csv), context).totals;

  it('a transaction already in Nuqta is part of it, though it isn’t added again', () => {
    const csv = 'الاسم,دفعت,التاريخ\nسامي,500,2026-01-05\nمنى,300,2026-01-05\nالإجمالي,800,';
    const context: ReviewContext = {
      ...nobody,
      existing: new Map([['سامي', 's']]),
      recorded: new Set([recordedKey('s', 'PAID', 50000, '2026-01-05')]),
    };
    expect(summarize(review(csv), context).toAdd).toHaveLength(1);
    expect(totals(csv, context)).toBe('match');
    // A row the user takes out is still a difference.
    const data = review(csv);
    data.items[1].included = false;
    expect(summarize(data, context).totals).toBe('mismatch');
  });

  it('subtotals are added up, and a grand total after them is the one checked', () => {
    const blocks = 'الاسم,دفعت\nسامي,500\nإجمالي,500\nمنى,300\nهدى,200\nإجمالي,500';
    expect(totals(blocks)).toBe('match');
    expect(totals(`${blocks}\nالإجمالي الكلي,1000`)).toBe('match');
    expect(totals(`${blocks}\nالإجمالي الكلي,900`)).toBe('mismatch');
    expect(totals(blocks.replace('منى,300', 'منى,350'))).toBe('mismatch');
    // A total that runs on from block to block.
    expect(totals('الاسم,دفعت\nسامي,500\nإجمالي,500\nمنى,300\nإجمالي,800')).toBe('match');
  });
});

describe('finding 14: what the app can’t keep waits for an edit', () => {
  const LONG = 'م'.repeat(501);

  it('the long note of a person with no amount, unless they are in Nuqta already', () => {
    const [item] = review(`الاسم,دفعت,ملاحظات\nسارة,,${LONG}`).items;
    expect(itemState(item, nobody)).toMatchObject({
      group: 'fix',
      issue: 'noteTooLong',
      ticked: false,
    });
    const context = { ...nobody, existing: new Map([['ساره', 'id']]) };
    expect(itemState(item, context)).toMatchObject({ group: 'noAmount', issue: null, known: true });
  });

  it('a person of the People tab with a long name or notes, and the notes can be edited', () => {
    const head = 'الاسم,القرابة,الموبايل,عدد المعاملات,إجمالي استلمت,إجمالي دفعت,ملاحظات عن الشخص';
    const { tabs, people } = workbookTables([
      sheet('المعاملات', 'الاسم,التاريخ,استلمت,دفعت,المناسبة,ملاحظات,القرابة,الموبايل'),
      sheet('الأشخاص', `${head}\n${'س'.repeat(101)},,,0,,,\nمنى,,,0,,,${LONG}\nهدى,,,0,,,جارتنا`),
    ]);
    const ticks = firstTicks(tabs);
    const { items } = reviewTabs(groupTabs(tabs.filter((t) => ticks.has(t.id))), TODAY, people);
    expect(items.map((i: ImportItem) => itemState(i, nobody).issue)).toEqual([
      'nameTooLong',
      'noteTooLong',
      null,
    ]);
    expect(settledPeople([{ ...items[1], note: 'قصيرة' }, items[2]]).map((p) => p.notes)).toEqual([
      'قصيرة',
      'جارتنا',
    ]);
  });
});

describe('finding 16: dates from Excel for Mac’s old setting', () => {
  const day = (pr: string) =>
    book(
      [
        ['الاسم', 'التاريخ'],
        ['سامي', 44717],
      ],
      ['General', 'dd/mm/yyyy'],
      pr,
    )[0].rows[1][1];

  it('are counted from 1904 when the file says so', () => {
    expect(day('')).toBe('2022-06-05');
    expect(day('<workbookPr date1904="0"/>')).toBe('2022-06-05');
    expect(day('<workbookPr date1904="1" defaultThemeVersion="1"/>')).toBe('2026-06-06');
    expect(day('<workbookPr date1904="true"/>')).toBe('2026-06-06');
  });
});
