import { parseCsv } from '@/features/sheetImport/csv';
import {
  buildPlan,
  foldLabel,
  guessMapping,
  mappingIsComplete,
  mappingIsDefault,
  mergeNotes,
  readAmount,
  toTable,
} from '@/features/sheetImport/plan';

const table = (csv: string) => toTable(parseCsv(csv))!;

describe('guessMapping', () => {
  it('finds the default headers in any order', () => {
    const m = guessMapping(['ملاحظات', 'استلمت', 'الاسم', 'دفعت']);
    expect(m).toEqual({ name: 2, paid: 3, received: 1, notes: 0, net: null });
    expect(mappingIsDefault(m)).toBe(true);
  });

  it('accepts the older names and spelling variants', () => {
    const m = guessMapping(['إسم', 'دين علينا', 'نقطه بره', 'الصافى', 'ملاحظة']);
    expect(m).toEqual({ name: 0, received: 1, paid: 2, net: 3, notes: 4 });
  });

  it('leaves unknown headers for the user to choose', () => {
    const m = guessMapping(['الاسم', 'عمود 1', 'عمود 2']);
    expect(m.paid).toBeNull();
    expect(m.received).toBeNull();
    expect(mappingIsComplete(m)).toBe(false);
    expect(mappingIsComplete({ ...m, paid: 1 })).toBe(true);
  });
});

describe('readAmount', () => {
  it.each([
    ['', 0],
    ['0', 0],
    ['1,500', 150000],
    ['١٢٠٠', 120000],
    ['250 ج.م', 25000],
    ['12.5', 1250],
  ])('%s → %d', (cell, minor) => {
    expect(readAmount(cell)).toEqual({ ok: true, minor });
  });

  it('refuses text and negative amounts unless signed', () => {
    expect(readAmount('abc').ok).toBe(false);
    expect(readAmount('-100').ok).toBe(false);
    expect(readAmount('-100', { signed: true })).toEqual({ ok: true, minor: -10000 });
  });
});

describe('buildPlan', () => {
  const csv = [
    'الاسم,دفعت,استلمت,الصافي,ملاحظات',
    'سامي,500,,-500,',
    'هدى,,1000,1000,من الفرح',
    'كريم,200,300,999,',
    ',,,,',
    'ليلى,abc,,,',
    'الإجمالي,700,1300,600,',
  ].join('\n');

  it('turns rows into people and transactions and skips the totals row', () => {
    const t = table(csv);
    const plan = buildPlan(t, guessMapping(t.headers), []);
    expect(plan.rows.map((r) => r.name)).toEqual(['سامي', 'هدى', 'كريم', 'ليلى']);
    expect(plan.newPersons).toBe(3);
    expect(plan.transactions).toBe(4);
    expect(plan.paidMinor).toBe(70000n);
    expect(plan.receivedMinor).toBe(130000n);
    expect(plan.issues).toBe(1);
    expect(plan.rows[3].issue).toBe('badPaid');
    expect(plan.rows[2].netMismatch).toBe(true);
    expect(plan.rows[0].netMismatch).toBe(false);
    expect(plan.totals).toBe('match');
    expect(plan.notes.get(`new:${foldLabel('هدى')}`)).toBe('من الفرح');
  });

  it('adds to an existing person and merges their notes once', () => {
    const t = table('الاسم,دفعت,استلمت,ملاحظات\nأحمد,100,,جديد\nاحمد,,50,قديم');
    const plan = buildPlan(t, guessMapping(t.headers), [{ id: 'p1', name: 'احمد', notes: 'قديم' }]);
    expect(plan.rows.every((r) => r.target.kind === 'existing')).toBe(true);
    expect(plan.newPersons).toBe(0);
    expect(plan.existingPersons).toBe(1);
    expect(plan.notes.get('p1')).toBe('قديم\nجديد');
    expect(plan.totals).toBe('none');
  });

  it('puts two rows of the same new name on one person', () => {
    const t = table('الاسم,دفعت,استلمت\nمنى,100,\nمُنى,,40');
    const plan = buildPlan(t, guessMapping(t.headers), []);
    expect(plan.newPersons).toBe(1);
    expect(plan.transactions).toBe(2);
  });

  it('flags a name two existing people share', () => {
    const t = table('الاسم,دفعت,استلمت\nعلي,100,');
    const plan = buildPlan(t, guessMapping(t.headers), [
      { id: 'a', name: 'علي', notes: null },
      { id: 'b', name: 'على', notes: null },
    ]);
    expect(plan.rows[0].issue).toBe('ambiguousName');
    expect(plan.transactions).toBe(0);
  });

  it('reports totals that do not match', () => {
    const t = table('الاسم,دفعت,استلمت\nعلي,100,\nالمجموع,999,0');
    expect(buildPlan(t, guessMapping(t.headers), []).totals).toBe('mismatch');
  });

  it('checks the sign of the net column against received minus paid', () => {
    const t = table('الاسم,دفعت,استلمت,الصافي\nعلي,,100,-100\nمنى,,100,100\nسعد,50,,-50');
    const plan = buildPlan(t, guessMapping(t.headers), []);
    expect(plan.rows.map((r) => r.netMismatch)).toEqual([true, false, false]);
  });

  it('flags a net it cannot read and skips a blank one', () => {
    const t = table('الاسم,دفعت,استلمت,الصافي\nعلي,,100,abc\nمنى,,100,');
    const plan = buildPlan(t, guessMapping(t.headers), []);
    expect(plan.rows.map((r) => r.netMismatch)).toEqual([true, false]);
  });
});

describe('mergeNotes', () => {
  it('adds a note that only appears inside a longer line', () => {
    expect(mergeNotes('قابلناه في فرح منى', 'منى')).toBe('قابلناه في فرح منى\nمنى');
  });

  it('keeps notes unchanged when the note is already a line', () => {
    expect(mergeNotes('أول\nمنى', 'منى')).toBe('أول\nمنى');
  });
});
