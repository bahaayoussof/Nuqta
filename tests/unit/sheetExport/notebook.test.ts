// The notebook export as an Excel file (Zaki, Dec 25): two tabs in the app's language, and the
// sheet import reads it back whole, in Arabic and English, also after LibreOffice saved it again.
import { strToU8, zipSync } from 'fflate';
import { readFileSync } from 'fs';
import { join } from 'path';

import {
  displayFileName,
  folderLine,
  folderName,
  readableFileName,
  savedFileName,
} from '@/features/sheetExport/exportFolder';
import {
  buildNotebook,
  type ExportOccasion,
  type ExportPerson,
  type ExportTransaction,
  exportFileName,
} from '@/features/sheetExport/notebookExport';
import {
  buildWorkbook,
  columnLetter,
  excelSerial,
  xmlText,
} from '@/features/sheetExport/xlsxWriter';
import { buildReview, detectColumns, itemState } from '@/features/sheetImport/plan';
import { workbookTables } from '@/features/sheetImport/workbookTables';
import {
  isDateFormat,
  MAX_UNPACKED_BYTES,
  readXlsx,
  serialToIso,
} from '@/features/sheetImport/xlsxReader';
import { looksLikeXlsx } from '@/features/sheetImport/xlsxSniff';

jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: 'EG' }] }));

const mockDisplayName = jest.fn<string | null, [string]>(() => null);
jest.mock('../../../modules/folder-name', () => ({
  NuqtaFolderName: { displayName: (uri: string) => mockDisplayName(uri) },
}));

const P = (
  id: string,
  name: string,
  relationship: string | null,
  phone: string | null,
  notes: string | null = null,
): ExportPerson => ({ id, name, relationship, phone, notes });
let n = 0;
const T = (
  pid: string,
  direction: 'RECEIVED' | 'PAID',
  minor: number,
  date: string,
  occasion: string | null,
  note: string | null,
): ExportTransaction => ({
  id: String(++n),
  person_id: pid,
  person_name: null,
  occasion_id: null,
  occasion_title: occasion,
  direction,
  amount_minor: minor,
  transaction_date: date,
  note,
  created_at: `${date}T10:00:00Z`,
});

const persons = [
  P('1', 'أحمد سامي', 'أخويا', '+201012345678', 'ساكن جنبنا'),
  P('2', 'منى خالد', 'بنت خالتي', '+966501234567'),
  P('3', 'مصطفى علي', 'صاحبي', null),
  P('4', 'هدى محمود', 'جارتنا', '+201223344556'),
  P('5', 'يوسف رامي', 'زميل الشغل', null, '=SUM(A1) جرّب'),
];
const transactions = [
  T('1', 'PAID', 50000, '2025-02-14', 'فرح أحمد', null),
  T('1', 'RECEIVED', 150000, '2026-05-02', 'فرحي', 'قال مبروك وجه بدري، وقعد معانا لآخر الفرح'),
  T('2', 'RECEIVED', 200000, '2026-06-20', 'فرحي', null),
  T('3', 'PAID', 100000, '2026-01-10', 'سبوع مصطفى', null),
  T('4', 'RECEIVED', 75050, '2026-03-03', null, 'نقطة في الإيد,\nسطر تاني'),
];

const file = (language: 'ar' | 'en') => {
  const nb = buildNotebook(persons, transactions, language);
  return buildWorkbook(nb.sheets, nb.options);
};
const context = { existing: new Map(), recorded: new Set<string>(), mode: 'add' as const };
const EXPECTED = [
  ['أحمد سامي', 'PAID', 50000, '2025-02-14', ''],
  ['أحمد سامي', 'RECEIVED', 150000, '2026-05-02', 'قال مبروك وجه بدري، وقعد معانا لآخر الفرح'],
  ['مصطفى علي', 'PAID', 100000, '2026-01-10', ''],
  ['منى خالد', 'RECEIVED', 200000, '2026-06-20', ''],
  ['هدى محمود', 'RECEIVED', 75050, '2026-03-03', 'نقطة في الإيد,\nسطر تاني'],
];

function readBack(bytes: Uint8Array) {
  const { table, people } = workbookTables(readXlsx(bytes));
  const columns = detectColumns(table!);
  const review = buildReview(table!, columns, '2030-01-01');
  return {
    targets: columns.map((c) => c.target),
    items: review.items.map((i) => {
      const s = itemState(i, context);
      expect(s.ticked).toBe(true);
      return [i.name, i.direction, i.amountMinor, i.date, i.note];
    }),
    people,
  };
}

describe('the Excel file', () => {
  it.each(['ar', 'en'] as const)('is read back by the import, whole (%s)', (language) => {
    const bytes = file(language);
    expect(looksLikeXlsx(bytes)).toBe(true);
    const back = readBack(bytes);
    expect(back.targets).toEqual([
      'name',
      'date',
      'received',
      'paid',
      'ignore',
      'notes',
      'ignore',
      'ignore',
    ]);
    expect(back.items).toEqual(EXPECTED);
    // The People tab: details for every person, the totals row never one of them.
    expect([...back.people!.keys()]).toHaveLength(5);
    expect(back.people!.get('احمدسامي')).toEqual({
      name: 'أحمد سامي',
      relationship: 'أخويا',
      phone: '010 12345678',
      notes: 'ساكن جنبنا',
    });
    expect(back.people!.get('مني خالد'.replace(' ', ''))?.phone).toBe('+966 50 123 4567');
    expect(back.people!.get('يوسفرامي')?.notes).toBe('=SUM(A1) جرّب');
    expect([...back.people!.keys()].some((k) => k.includes('اجمالي') || k === 'total')).toBe(false);
  });

  it.each(['ar', 'en'] as const)(
    'is still read whole after LibreOffice saved it again (%s)',
    (language) => {
      const bytes = new Uint8Array(
        readFileSync(
          join(__dirname, `../../fixtures/sheetExport/${language}-resaved-libreoffice.xlsx`),
        ),
      );
      const back = readBack(bytes);
      // The fixture is the same notebook, saved again by LibreOffice (shared strings, its styles).
      expect(back.items).toEqual(EXPECTED);
      expect(back.people!.get('يوسفرامي')?.notes).toBe('=SUM(A1) جرّب');
    },
  );

  it('opens right to left in Arabic, with Arabic tab names and dates as days', () => {
    const sheets = readXlsx(file('ar'));
    expect(sheets.map((s) => s.name)).toEqual(['المعاملات', 'الأشخاص']);
    expect(sheets[0].rows[0]).toEqual([
      'الاسم',
      'التاريخ',
      'استلمت',
      'دفعت',
      'المناسبة',
      'ملاحظات',
      'القرابة',
      'الموبايل',
    ]);
    expect(sheets[1].rows.at(-1)!.slice(0, 6)).toEqual(['الإجمالي', '', '', '5', '4250.5', '1500']);
    expect(readXlsx(file('en')).map((s) => s.name)).toEqual(['Transactions', 'People']);
  });

  it('names the file in the app’s language', () => {
    expect(exportFileName('ar', '2026-12-25')).toBe('دفتر النقطة 2026-12-25.xlsx');
    expect(exportFileName('en', '2026-12-25')).toBe('Nuqta notebook 2026-12-25.xlsx');
  });

  it('keeps a cell that looks like a formula as text', () => {
    const { buildWorkbook: build } = jest.requireActual('@/features/sheetExport/xlsxWriter');
    const bytes = build(
      [
        {
          name: 'x',
          columns: [{ header: 'a', kind: 'text' }],
          rows: [[{ kind: 'text', value: '=1+1' }]],
        },
      ],
      { rtl: false, dateFormat: 'd mmm yyyy' },
    );
    expect(readXlsx(bytes)[0].rows[1]).toEqual(['=1+1']);
  });
});

describe('occasions (Zaki, Dec 27)', () => {
  const O = (
    id: string,
    title: string,
    date: string | null,
    notes: string | null = null,
  ): ExportOccasion => ({
    id,
    title,
    date,
    notes,
    created_at: `2026-01-0${id.length}T00:00:00Z`,
  });
  // Two of the same name on different days, one undated, one with no transactions at all.
  const occasions = [
    O('a', 'فرحي', '2026-05-02', 'قاعة النيل'),
    O('b', 'فرحي', '2025-01-01'),
    O('c', 'سبوع مصطفى', null),
    O('d', 'عيد ميلاد', '2026-09-09'),
  ];
  const linked = [
    { ...T('1', 'RECEIVED', 150000, '2026-05-02', 'فرحي', null), occasion_id: 'a' },
    { ...T('2', 'PAID', 20000, '2025-01-01', 'فرحي', null), occasion_id: 'b' },
    { ...T('3', 'PAID', 100000, '2026-01-10', 'سبوع مصطفى', null), occasion_id: 'c' },
    T('4', 'RECEIVED', 75050, '2026-03-03', null, null),
  ];
  const withOccasions = (language: 'ar' | 'en') => {
    const nb = buildNotebook(persons, linked, language, occasions);
    return buildWorkbook(nb.sheets, nb.options);
  };

  it.each(['ar', 'en'] as const)('are read back with each row’s own one (%s)', (language) => {
    const { table, people, occasions: back } = workbookTables(readXlsx(withOccasions(language)));
    // The transactions and the people are still taken from their own tabs.
    expect(table!.rows).toHaveLength(4);
    expect(people!.size).toBe(5);
    expect(back!.list).toEqual([
      { title: 'عيد ميلاد', date: '2026-09-09', notes: null, number: null },
      { title: 'فرحي', date: '2026-05-02', notes: 'قاعة النيل', number: null },
      { title: 'فرحي', date: '2025-01-01', notes: null, number: null },
      { title: 'سبوع مصطفى', date: null, notes: null, number: null },
    ]);
    // Rows are by person name: أحمد، مصطفى، منى، then هدى, who has no occasion.
    expect([...back!.byLine]).toEqual([
      [2, { title: 'فرحي', date: '2026-05-02', number: null }],
      [3, { title: 'سبوع مصطفى', date: null, number: null }],
      [4, { title: 'فرحي', date: '2025-01-01', number: null }],
    ]);
    // Neither new column is taken for one the import already knows.
    const targets = detectColumns(table!).map((c) => c.target);
    expect(targets).toEqual([
      'name',
      'date',
      'received',
      'paid',
      'ignore',
      'ignore',
      'notes',
      'ignore',
      'ignore',
    ]);
  });

  it('are numbered when two share name and date, and each row says which one', () => {
    const twins = [O('a', 'فرحي', '2026-05-02'), O('bb', 'فرحي', '2026-05-02')];
    const rows = [
      { ...T('1', 'PAID', 100, '2026-05-02', 'فرحي', null), occasion_id: 'bb' },
      { ...T('2', 'PAID', 200, '2026-05-02', 'فرحي', null), occasion_id: 'a' },
    ];
    const nb = buildNotebook(persons, rows, 'ar', twins);
    const { occasions: back } = workbookTables(readXlsx(buildWorkbook(nb.sheets, nb.options)));
    expect(back!.list.map((o) => o.number).sort()).toEqual([1, 2]);
    expect([...back!.byLine.values()].map((r) => r.number)).toEqual([2, 1]);
  });

  it('have their own tab after the others, with counts and totals', () => {
    const sheets = readXlsx(withOccasions('ar'));
    expect(sheets.map((s) => s.name)).toEqual(['المعاملات', 'الأشخاص', 'المناسبات']);
    expect(sheets[0].rows[0].slice(4, 6)).toEqual(['المناسبة', 'تاريخ المناسبة']);
    expect(sheets[2].rows[0]).toEqual([
      'المناسبة',
      'التاريخ',
      'عدد المعاملات',
      'إجمالي استلمت',
      'إجمالي دفعت',
      'ملاحظات عن المناسبة',
    ]);
    expect(sheets[2].rows[1].slice(0, 3)).toEqual(['عيد ميلاد', '2026-09-09', '0']);
    expect(sheets[2].rows[2].slice(0, 4)).toEqual(['فرحي', '2026-05-02', '1', '1500']);
  });

  it('are nowhere in a notebook that has none, or in an older file', () => {
    expect(readXlsx(file('ar'))).toHaveLength(2);
    expect(workbookTables(readXlsx(file('ar'))).occasions).toBeNull();
    const old = new Uint8Array(
      readFileSync(join(__dirname, '../../fixtures/sheetExport/ar-resaved-libreoffice.xlsx')),
    );
    expect(workbookTables(readXlsx(old)).occasions).toBeNull();
  });

  // Builds before 1.2.0 was released exported a type column beside the name.
  it('are still read from a file that has the old type column', () => {
    const tab = {
      name: 'المناسبات',
      rows: [
        [
          'المناسبة',
          'النوع',
          'التاريخ',
          'عدد المعاملات',
          'إجمالي استلمت',
          'إجمالي دفعت',
          'ملاحظات عن المناسبة',
        ],
        ['فرحي', 'زفاف / فرح', '02/05/2026', '0', '', '', 'قاعة النيل'],
      ],
    };
    const { table, occasions: found } = workbookTables([tab]);
    expect(table).toBeNull();
    expect(found!.list).toEqual([
      { title: 'فرحي', date: '2026-05-02', notes: 'قاعة النيل', number: null },
    ]);
  });

  it('take a hand-made list with occasion and type columns for gifts, not for occasions', () => {
    const sheet = {
      name: 's',
      rows: [
        ['الاسم', 'المناسبة', 'النوع', 'دفعت'],
        ['هدى', 'فرح', 'زفاف', '100'],
      ],
    };
    const { table, occasions: found } = workbookTables([sheet]);
    expect(found).toBeNull();
    expect(table!.rows).toHaveLength(1);
  });
});

describe('xlsx helpers', () => {
  it('writes columns, dates and text safely', () => {
    expect([0, 25, 26, 701].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'ZZ']);
    expect(excelSerial('2026-12-25')).toBe(46381);
    expect(serialToIso(46381)).toBe('2026-12-25');
    expect(xmlText('a<b & "c"\u0001')).toBe('a&lt;b &amp; &quot;c&quot;');
  });

  it('refuses a small file that unpacks past the limit', () => {
    const bytes = zipSync({
      'xl/workbook.xml': strToU8('<workbook/>'),
      'xl/sharedStrings.xml': new Uint8Array(MAX_UNPACKED_BYTES),
    });
    expect(bytes.length).toBeLessThan(5 * 1024 * 1024);
    expect(() => readXlsx(bytes)).toThrow('too large');
  });

  it('tells date formats from number formats', () => {
    expect(
      ['dd/mm/yyyy', 'd mmm yyyy', 'yyyy-mm-dd', '[$-ar-EG]dd/mm/yyyy'].every(isDateFormat),
    ).toBe(true);
    expect(['#,##0', '#,##0.00', 'General', '0%', 'mm:ss', '0.00'].some(isDateFormat)).toBe(false);
  });

  it('reads the folder and file names from Android’s addresses', () => {
    const tree = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FNuqta';
    expect(folderName(tree)).toBe('Nuqta');
    expect(
      folderName('content://com.android.externalstorage.documents/tree/primary%3A'),
    ).toBeNull();
    expect(
      savedFileName(
        `${tree}/document/primary%3ADocuments%2FNuqta%2F${encodeURIComponent('دفتر النقطة 2026-12-25 (1).xlsx')}`,
        'دفتر النقطة 2026-12-25.xlsx',
      ),
    ).toBe('دفتر النقطة 2026-12-25 (1).xlsx');
    expect(savedFileName('content://x/document/12345', 'a.xlsx')).toBe('a.xlsx');
  });

  // Phone test on edb2931 (Dec 25): the sheet said "الفولدر اللي اخترته" for every folder, because
  // Android's Directory.uri ends with "/".
  it('names the folder from the shapes Android really gives', () => {
    const base = 'content://com.android.externalstorage.documents/tree/';
    expect(folderName(`${base}primary%3ADocuments%2FNuqtaTest/`)).toBe('NuqtaTest');
    expect(folderName(`${base}primary%3ADocuments/`)).toBe('Documents');
    expect(folderName(`${base}primary%3ADocuments%2FA%2FB%20C/`)).toBe('B C');
    expect(
      folderName(`${base}primary%3ADocuments%2FNuqtaTest/document/primary%3ADocuments%2FNuqtaTest`),
    ).toBe('NuqtaTest');
    expect(folderName(`${base}primary%3ADocuments/document/primary%3ADocuments%2FNuqtaTest/`)).toBe(
      'NuqtaTest',
    );
    expect(folderName(`${base}primary%3A/`)).toBeNull();
    expect(folderName(`${base}1A2B-3C4D%3A/`)).toBeNull();
  });

  // Phone test (Dec 31): "فولدر 2164" for a folder picked from Android's Downloads app, whose
  // addresses hold only a number. The app asks Android for the name (Zaki, Dec 31).
  it('takes the name Android gives a folder the Downloads app only numbers', () => {
    const base = 'content://com.android.providers.downloads.documents/tree/';
    mockDisplayName.mockReturnValueOnce('Nuqta');
    expect(folderName(`${base}msd%3A2164/`)).toBe('Nuqta');
    expect(mockDisplayName).toHaveBeenLastCalledWith(`${base}msd%3A2164/`);
  });

  it('shows what the address holds when Android gives no name', () => {
    const base = 'content://com.android.providers.downloads.documents/tree/';
    expect(folderName(`${base}msd%3A2164/`)).toBe('2164');
    expect(folderName(`${base}msd%3A2164/document/msd%3A2164/`)).toBe('2164');
    mockDisplayName.mockReturnValueOnce('  ');
    expect(folderName(`${base}raw%3A%2Fstorage%2Femulated%2F0%2FDownload%2FNuqta/`)).toBe('Nuqta');
    mockDisplayName.mockImplementationOnce(() => {
      throw new Error('no longer allowed');
    });
    expect(
      folderName('content://com.android.externalstorage.documents/tree/primary%3ADocuments/'),
    ).toBe('Documents');
  });

  it('reads a picked file’s name only when its address holds it', () => {
    expect(
      readableFileName(
        'content://com.android.externalstorage.documents/document/primary%3ADownload%2Fsample.csv',
      ),
    ).toBe('sample.csv');
    expect(
      readableFileName(
        `content://com.android.externalstorage.documents/document/primary%3ADocuments%2F${encodeURIComponent('دفتر النقطة 2026-12-25.xlsx')}`,
      ),
    ).toBe('دفتر النقطة 2026-12-25.xlsx');
    // The Downloads app numbers its files: no name to show.
    expect(
      readableFileName('content://com.android.providers.downloads.documents/document/msf%3A2247'),
    ).toBeNull();
    expect(readableFileName('content://media/external/file/2247')).toBeNull();
  });

  it('keeps the date and extension of an Arabic file name left to right, on screen only', () => {
    const LRI = '\u2066';
    const PDI = '\u2069';
    expect(displayFileName('دفتر النقطة 2026-12-25.xlsx')).toBe(
      `دفتر النقطة ${LRI}2026-12-25.xlsx${PDI}`,
    );
    expect(displayFileName('دفتر النقطة 2026-12-25 (1).xlsx')).toBe(
      `دفتر النقطة ${LRI}2026-12-25 (1).xlsx${PDI}`,
    );
    expect(displayFileName('Nuqta notebook 2026-12-25.xlsx')).toBe(
      'Nuqta notebook 2026-12-25.xlsx',
    );
    expect(displayFileName('نقطة.csv')).toBe(`نقطة${LRI}.csv${PDI}`);
  });
});

describe('folderLine', () => {
  const say = (folder: string) => `فولدر ${folder}`;
  it('isolates the name and starts the line in the app direction', () => {
    expect(folderLine(say, 'Nuqta (1)', 'ar')).toBe('\u200Fفولدر \u2068Nuqta (1)\u2069');
    expect(folderLine((f) => `${f} folder`, 'نقطة', 'en')).toBe('\u200E\u2068نقطة\u2069 folder');
  });
});
