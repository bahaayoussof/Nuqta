import { parseCsv } from '@/features/sheetImport/csv';

describe('parseCsv', () => {
  it('reads a Google Sheets CSV with a BOM, CRLF and quoted cells', () => {
    const text =
      '﻿الاسم,دفعت,استلمت,ملاحظات\r\nسامي,"1,500",,"قال ""شكرا""\nبعدين"\r\nهدى,200,300,\r\n';
    expect(parseCsv(text)).toEqual([
      ['الاسم', 'دفعت', 'استلمت', 'ملاحظات'],
      ['سامي', '1,500', '', 'قال "شكرا"\nبعدين'],
      ['هدى', '200', '300', ''],
    ]);
  });

  it('detects tab and semicolon separators from the first line', () => {
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a;b\n1,5;2')).toEqual([
      ['a', 'b'],
      ['1,5', '2'],
    ]);
  });

  it('drops the invisible direction marks around a cell', () => {
    expect(parseCsv('\u200e01012345678,\u2066سامي\u2069,"\u200f=1"')).toEqual([
      ['01012345678', 'سامي', '=1'],
    ]);
  });

  it('returns no rows for empty text', () => {
    expect(parseCsv('')).toEqual([]);
  });
});
