import { strFromU8, unzipSync } from 'fflate';

import { isForeign } from './plan';

/**
 * Reads the sheets of an .xlsx file into rows of text cells, for the sheet import (owner, Dec 25):
 * Nuqta's own export, and the same file after Excel or Google Sheets saved it again. Text from
 * the shared strings or inline, numbers as plain digits (`1500`, `125.5`), and date cells (a date
 * number format) as `YYYY-MM-DD`. A number Excel shows in another currency keeps its sign (`$ 100`),
 * so that it isn't taken for pounds. Formulas give their saved result. Cells are not trimmed here.
 */

export interface XlsxSheet {
  name: string;
  rows: string[][];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** XML text back to plain text, with OOXML's `_x000D_` escapes. */
export function unescapeXml(text: string): string {
  return text
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
      if (code[0] === '#') {
        const n =
          code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
        return n <= 0x10ffff ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[code.toLowerCase()] ?? m;
    })
    .replace(/_x([0-9a-f]{4})_/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? unescapeXml(m[1]) : null;
};

/** Every `<t>` of a string item, without phonetic runs. */
function itemText(xml: string): string {
  const body = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let out = '';
  for (const m of body.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g))
    out += m[1] ?? '';
  return unescapeXml(out);
}

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]);

/** A number format that shows a date: d, m or y outside quotes and brackets, and no h or s only. */
export function isDateFormat(code: string): boolean {
  const bare = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '').toLowerCase();
  return /[dy]/.test(bare) || (/m/.test(bare) && !/[hs]/.test(bare) && !/0/.test(bare));
}

/**
 * Excel's own formats for money, which it shows in the currency of the phone or computer. A file
 * should spell them out; one that doesn't says nothing of the currency, so they count as dollars.
 */
const BUILTIN_MONEY_FORMATS = new Set([5, 6, 7, 8, 42, 44]);

/** The currency other than the Egyptian pound a number format shows beside the number, or `''`. */
export function formatCurrency(code: string): string {
  // In order: a gap as wide as a character, a repeated one, quoted text, an escaped character, a
  // currency, a colour or condition, a currency's sign as it is, and the end of the first section
  // (the others are for negatives and zero, with the same currency).
  const parts = code.matchAll(
    /_.|\*.|"([^"]*)"|\\(.)|\[\$([^\]-]*)[^\]]*\]|\[[^\]]*\]|(\p{Sc})|(;)/gu,
  );
  let text = '';
  for (const m of parts) {
    if (m[5]) break;
    text += m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
  }
  const mark = text.trim();
  return isForeign(mark) ? mark : '';
}

/** Excel's last day, 31 December 9999: a bigger number isn't a date, whatever its format. */
const MAX_SERIAL = 2_958_465;
/** How far the 1904 system of old Excel for Mac is from the 1900 one. */
const DAYS_TO_1904 = 1462;

/** Excel's day number (the 1900 system) as `YYYY-MM-DD`. */
export function serialToIso(serial: number): string {
  const ms = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** `B12` → 1. */
function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.toUpperCase()) {
    if (ch < 'A' || ch > 'Z') break;
    n = n * 26 + (ch.charCodeAt(0) - 64);
  }
  return n - 1;
}

/** `750.5000000001` → `750.5`: what the cell showed, as plain digits. */
function numberText(v: string): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return String(Math.round(n * 1e6) / 1e6);
}

/** The most the parts read here may unpack to: far above any real notebook's file. */
export const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;

export function readXlsx(bytes: Uint8Array): XlsxSheet[] {
  // A small file can unpack to gigabytes and take the app down with it, so the sizes the zip
  // declares are added up before each part is unpacked (fflate never writes past them).
  let unpacked = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      const wanted =
        f.name === 'xl/workbook.xml' ||
        f.name === 'xl/_rels/workbook.xml.rels' ||
        f.name === 'xl/sharedStrings.xml' ||
        f.name === 'xl/styles.xml' ||
        f.name.startsWith('xl/worksheets/');
      if (!wanted) return false;
      unpacked += Math.max(f.size, f.originalSize);
      if (unpacked > MAX_UNPACKED_BYTES) throw new Error('workbook unpacks too large');
      return true;
    },
  });
  const text = (name: string) => (files[name] ? strFromU8(files[name]) : null);

  const workbook = text('xl/workbook.xml');
  if (!workbook) throw new Error('not a workbook');

  const from1904 = /^(1|true)$/.test(
    attr(/<workbookPr\b[^>]*>/.exec(workbook)?.[0] ?? '', 'date1904') ?? '',
  );

  const targets = new Map<string, string>();
  for (const m of (text('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id');
    const target = attr(m[0], 'Target');
    if (!id || !target) continue;
    targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`);
  }

  const shared = [
    ...(text('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g),
  ].map((m) => itemText(m[1] ?? ''));

  // Which cell formats are dates, and which show another currency.
  const styles = text('xl/styles.xml') ?? '';
  const customFormats = new Map<number, string>();
  for (const m of styles.matchAll(/<numFmt\b[^>]*>/g)) {
    const id = Number(attr(m[0], 'numFmtId'));
    const code = attr(m[0], 'formatCode');
    if (code !== null) customFormats.set(id, code);
  }
  const cellXfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  const cellStyles = [...cellXfs.matchAll(/<xf\b[^>]*>/g)].map((m) => {
    const id = Number(attr(m[0], 'numFmtId') ?? 0);
    const custom = customFormats.get(id);
    return custom !== undefined
      ? { date: isDateFormat(custom), currency: formatCurrency(custom) }
      : {
          date: BUILTIN_DATE_FORMATS.has(id),
          currency: BUILTIN_MONEY_FORMATS.has(id) ? '$' : '',
        };
  });
  const numberCell = (v: string, style: (typeof cellStyles)[number] | undefined): string => {
    const n = Number(v);
    const day = from1904 ? n + DAYS_TO_1904 : n;
    if (style?.date && n >= 0 && day <= MAX_SERIAL) return serialToIso(day);
    return style?.currency && n !== 0 ? `${style.currency} ${numberText(v)}` : numberText(v);
  };

  const sheets: XlsxSheet[] = [];
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], 'name') ?? '';
    const id = attr(m[0], 'r:id');
    const path = id ? targets.get(id) : undefined;
    const xml = path ? text(path) : null;
    if (xml === null) continue;

    const rows: string[][] = [];
    let nextRow = 0;
    for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const rowAttr = /\sr="(\d+)"/.exec(r[1]);
      const rowIndex = rowAttr ? Number(rowAttr[1]) - 1 : nextRow;
      nextRow = rowIndex + 1;
      const cells: string[] = [];
      let nextCol = 0;
      for (const c of (r[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const tag = c[1];
        const ref = attr(` ${tag}`, 'r');
        const col = ref ? columnIndex(ref) : nextCol;
        nextCol = col + 1;
        const inner = c[2] ?? '';
        const type = attr(` ${tag}`, 't') ?? 'n';
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        let value = '';
        if (type === 'inlineStr') value = itemText(/<is>([\s\S]*?)<\/is>/.exec(inner)?.[1] ?? '');
        else if (v === undefined) value = '';
        else if (type === 's') value = shared[Number(v)] ?? '';
        else if (type === 'str' || type === 'e') value = unescapeXml(v);
        else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE';
        else value = numberCell(v, cellStyles[Number(attr(` ${tag}`, 's') ?? 0)]);
        while (cells.length < col) cells.push('');
        cells[col] = value;
      }
      while (rows.length < rowIndex) rows.push([]);
      rows[rowIndex] = cells;
    }
    sheets.push({ name, rows });
  }
  return sheets;
}
