// A file with several tabs (spec 019): which ones are listed and ticked, how they are grouped by
// their headers, and the one review they give.
import {
  assignTarget,
  buildReview,
  detectColumns,
  existingPeople,
  itemState,
  resultRows,
  summarize,
} from '@/features/sheetImport/plan';
import {
  firstTicks,
  groupTabs,
  reviewTabs,
  settledPeople,
  type SheetTab,
} from '@/features/sheetImport/tabs';
import { workbookTables } from '@/features/sheetImport/workbookTables';

const TODAY = '2030-01-01';
const sheet = (name: string, csv: string) => ({
  name,
  rows: csv.split('\n').map((row) => row.split(',')),
});
const read = (...sheets: ReturnType<typeof sheet>[]) => workbookTables(sheets);
const kinds = (...sheets: ReturnType<typeof sheet>[]) =>
  read(...sheets).tabs.map((tab) => [tab.name, tab.kind]);
const nobody = { existing: new Map(), recorded: new Set<string>(), mode: 'add' as const };
const reviewOf = (tabs: readonly SheetTab[]) => {
  const ticks = firstTicks(tabs);
  return reviewTabs(groupTabs(tabs.filter((tab) => ticks.has(tab.id))), TODAY);
};

const COVER = sheet('الغلاف', 'نقطة العيلة\nاتكتب سنة 2026\n\nملاحظة,للعيلة بس');
const Y2024 = sheet('2024', 'الاسم,دفعت,استلمت\nسامي,500,\nمنى,,300\nالإجمالي,500,300');
const Y2025 = sheet('2025', 'الاسم,دفعت,استلمت\nسامي,,750\nليلى,200,');

describe('which tabs are listed', () => {
  it('every tab with the headers, wherever it stands, and no cover', () => {
    const { tabs } = read(COVER, Y2024, Y2025);
    expect(tabs.map((t) => [t.name, t.kind, t.rows, t.paidMinor, t.receivedMinor])).toEqual([
      ['2024', 'data', 2, 50000n, 30000n],
      ['2025', 'data', 2, 20000n, 75000n],
    ]);
    expect([...firstTicks(tabs)]).toEqual(tabs.map((t) => t.id));
  });

  it.each([
    ['ملخص', 'السنة,دفعت\n2024,1\n2025,2'],
    ['ملخص 2025', 'الاسم,دفعت\nسامي,1'],
    ['Summary', 'Name,Paid\nSami,1'],
    ['الإجمالي 2025', 'الاسم,دفعت\nسامي,1'],
    ['شيت 3', 'الاسم,المجموع (ج.م)\nسامي,500'],
    ['شيت 3', 'الاسم,إجمالي المدفوع,إجمالي المستلم\nسامي,500,1250'],
  ])('a summary, by its name or its total headers: %s', (name, csv) => {
    const { tabs } = read(Y2024, Y2025, sheet(name, csv));
    expect(tabs.map((t) => t.kind)).toEqual(['data', 'data', 'summary']);
    expect([...firstTicks(tabs)]).toEqual([0, 1]);
  });

  it.each(['مجموعة الشغل', 'مجموع الشلة', 'فرح أحمد', 'Sheet1'])(
    'a name that only looks like one is an ordinary tab: %s',
    (name) => expect(kinds(Y2024, sheet(name, 'الاسم,دفعت\nكريم,7'))[1]).toEqual([name, 'data']),
  );

  it('a tab that adds up the others is a summary, whatever its name', () => {
    const sums = sheet('شيت 3', 'الاسم,دفعت,استلمت\nسنة 2024,500,300\nسنة 2025,200,750');
    expect(kinds(sums, Y2024, Y2025).map((k) => k[1])).toEqual(['summary', 'data', 'data']);
    // Only one of the two sums agrees.
    const near = sheet('شيت 3', 'الاسم,دفعت,استلمت\nسنة 2024,500,300\nسنة 2025,200,751');
    expect(kinds(near, Y2024, Y2025).map((k) => k[1])).toEqual(['data', 'data', 'data']);
  });

  it('with one other tab, equal totals are not enough', () => {
    const gifts = sheet('هدايا', 'الاسم,دفعت\nسامي,100\nسامي,200\nمنى,50');
    const byPerson = sheet('شيت 2', 'الاسم,دفعت\nسامي,300\nمنى,50');
    const chance = sheet('شيت 2', 'الاسم,دفعت\nهاني,350');
    expect(kinds(gifts, byPerson).map((k) => k[1])).toEqual(['data', 'summary']);
    expect(kinds(gifts, chance).map((k) => k[1])).toEqual(['data', 'data']);
    expect(kinds(gifts, { ...gifts, name: 'نسخة' }).map((k) => k[1])).toEqual(['data', 'data']);
  });

  it('names and amounts under other headers, or under none: listed, not ticked', () => {
    const other = sheet('قديم', 'المعزوم,القيمة\nسامي,500');
    const none = sheet('بدون', 'سامي,500\nمنى,300');
    const { tabs } = read(Y2024, other, none);
    expect(tabs.map((t) => t.kind)).toEqual(['data', 'unmatched', 'unmatched']);
    expect([...firstTicks(tabs)]).toEqual([0]);
  });

  it.each([
    ['only headers', 'الاسم,دفعت,استلمت'],
    ['names with no amount column', 'الاسم,العنوان\nسامي,طنطا'],
    ['rows numbered, and no amount', 'م,الاسم\n1,سامي\n2,منى'],
    ['amounts with no words', 'دفعت,استلمت\n500,300'],
    ['phones', 'الاسم,الموبايل\nسامي,01012345678'],
  ])('nothing to bring is not listed: %s', (_what, csv) => {
    expect(kinds(Y2024, sheet('تاب', csv))).toEqual([['2024', 'data']]);
  });

  it('a list of names with empty amounts is one: its people come', () => {
    const guests = sheet('معازيم', 'الاسم,دفعت\nسامي,\nمنى,');
    expect(kinds(Y2024, guests)[1]).toEqual(['معازيم', 'data']);
  });

  it('with none to list, the first one is still there to look at, and ticked', () => {
    const { tabs, table } = read(COVER, sheet('فاضي', 'الاسم,دفعت'));
    expect(tabs.map((t) => t.name)).toEqual(['الغلاف']);
    expect(table).toBe(tabs[0].table);
    expect(firstTicks(tabs).size).toBe(1);
  });
});

describe('the columns of several tabs', () => {
  const other = sheet('2025', 'الاسم,المدفوع,المستلم\nليلى,200,');

  it('the same headers share one list, different ones have their own', () => {
    expect(groupTabs(read(Y2024, Y2025).tabs).map((g) => g.tabs.map((t) => t.name))).toEqual([
      ['2024', '2025'],
    ]);
    const groups = groupTabs(read(Y2024, other).tabs);
    expect(groups.map((g) => g.columns.map((c) => [c.header, c.target]))).toEqual([
      [
        ['الاسم', 'name'],
        ['دفعت', 'paid'],
        ['استلمت', 'received'],
      ],
      [
        ['الاسم', 'name'],
        ['المدفوع', 'paid'],
        ['المستلم', 'received'],
      ],
    ]);
  });

  it('two tabs with no headers never share one', () => {
    const { tabs } = read(sheet('أ', 'سامي,500\nمنى,300'), sheet('ب', 'هاني,20\nليلى,10'));
    expect(groupTabs(tabs)).toHaveLength(2);
  });

  it('a tab that stays ticked keeps what the user chose', () => {
    const { tabs } = read(Y2024, other);
    const [first, second] = groupTabs(tabs);
    const changed = { ...first, columns: assignTarget(first.columns, 2, 'ignore') };
    const again = groupTabs([tabs[0]], [changed, second]);
    expect(again.map((g) => g.columns)).toEqual([changed.columns]);
  });
});

describe('one review of several tabs', () => {
  it('has every row once under its own id, in the file’s order, and no total', () => {
    const { tabs } = read(COVER, Y2024, Y2025);
    const { items } = reviewOf(tabs);
    expect(items.map((i) => [i.name, i.direction, i.amountMinor])).toEqual([
      ['سامي', 'PAID', 50000],
      ['منى', 'RECEIVED', 30000],
      ['سامي', 'RECEIVED', 75000],
      ['ليلى', 'PAID', 20000],
    ]);
    expect(new Set(items.map((i) => i.id)).size).toBe(4);
    // What a card says is what its rows give.
    const { paidMinor, receivedMinor } = summarize({ items, totals: null }, nobody);
    expect(paidMinor).toBe(tabs[0].paidMinor + tabs[1].paidMinor);
    expect(receivedMinor).toBe(tabs[0].receivedMinor + tabs[1].receivedMinor);
  });

  it('checks the sheet’s totals only when every tab has them', () => {
    const withTotal = sheet('2025', 'الاسم,دفعت,استلمت\nليلى,200,\nالإجمالي,200,0');
    const wrong = sheet('2025', 'الاسم,دفعت,استلمت\nليلى,200,\nالإجمالي,999,0');
    const totals = (...s: ReturnType<typeof sheet>[]) =>
      summarize(reviewOf(read(...s).tabs), nobody).totals;
    expect(totals(Y2024, withTotal)).toBe('match');
    expect(totals(Y2024, wrong)).toBe('mismatch');
    expect(totals(Y2024, Y2025)).toBe('none');
  });

  it('someone with no amount is there once, and not when a row gives them one', () => {
    const more = sheet('2026', 'الاسم,دفعت,استلمت\nسامى,,\nهدى,,0\nهدى,,');
    const { items } = reviewOf(read(Y2024, more).tabs);
    expect(items.filter((i) => i.settled).map((i) => i.name)).toEqual(['هدى']);
  });
});

describe('a person with no amount', () => {
  const table = read(sheet('ت', 'الاسم,دفعت,ملاحظات\nسامي,500,\nسارة,,بنت خالتي\nنادية,0,')).table!;
  const review = buildReview(table, detectColumns(table), TODAY);
  const sara = review.items[1];
  const context = { ...nobody, existing: existingPeople([{ id: 'id-1', name: 'نادية' }]) };

  it('starts ticked in the last group, unless their name is in Nuqta', () => {
    expect(itemState(sara, context)).toMatchObject({ group: 'noAmount', ticked: true });
    const nadia = { ...review.items[2], included: true };
    expect(itemState(nadia, context)).toMatchObject({ known: true, ticked: false });
    // Several people with the name, or "new person" chosen for the others: still nothing to add.
    const two = ['id-1', 'id-2'].map((id) => ({ id, name: 'نادية' }));
    const shared = { ...context, existing: existingPeople(two), mode: 'create' as const };
    expect(itemState(nadia, shared)).toMatchObject({ known: true, ticked: false });
  });

  it('isn’t a transaction: no sum, no type, and the note goes to the person', () => {
    const summary = summarize(review, context);
    expect(summary.toAdd.map((i) => i.name)).toEqual(['سامي']);
    expect(summary.counts).toEqual({ all: 3, PAID: 1, RECEIVED: 0 });
    expect(settledPeople(summary.people)).toEqual([
      { name: 'سارة', phone: null, relationship: null, notes: 'بنت خالتي' },
    ]);
  });

  it('the result says added, or skipped when unticked or in Nuqta already', () => {
    const outcome = (items: typeof review.items) =>
      resultRows({ items, totals: null }, context).map((r) => r.outcome);
    expect(outcome(review.items)).toEqual(['added', 'added', 'skipped']);
    expect(outcome([{ ...sara, included: false }])).toEqual(['skipped']);
  });

  it('a name that is too long waits for an edit', () => {
    const long = { ...sara, name: 'س'.repeat(101) };
    expect(itemState(long, context)).toMatchObject({ group: 'fix', issue: 'nameTooLong' });
  });
});

it('an amount that can’t be read, or a negative one, is not "no amount"', () => {
  const { table } = read(sheet('ت', 'الاسم,دفعت\nسامي,$20\nمنى,-5'));
  const { items } = buildReview(table!, detectColumns(table!), TODAY);
  expect(items.map((i) => [i.settled, itemState(i, nobody).issue])).toEqual([
    [undefined, 'badAmount'],
    [undefined, 'negativeAmount'],
  ]);
});
