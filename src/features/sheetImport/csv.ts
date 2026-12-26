/**
 * Reads a spreadsheet saved as CSV (Google Sheets: File → Download → CSV) into rows of cells.
 * Quoted cells may hold the separator, line breaks and doubled quotes (RFC 4180). The separator is
 * a comma, a semicolon or a tab, whichever the first line that has any uses most outside quotes (a
 * title line above the headers can have none). A leading byte-order mark is dropped and every
 * cell is trimmed, of spaces and of the invisible direction marks a sheet (or Nuqta's own export)
 * puts around a value.
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, '');
  const separator = detectSeparator(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else if (ch === separator) {
      row.push(trimCell(cell));
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(trimCell(cell));
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(trimCell(cell));
    rows.push(row);
  }
  return rows;
}

const EDGES = /^[\s\u200e\u200f\u2066-\u2069\ufeff]+|[\s\u200e\u200f\u2066-\u2069\ufeff]+$/g;

function trimCell(cell: string): string {
  return cell.replace(EDGES, '');
}

function detectSeparator(text: string): string {
  const counts = new Map<string, number>([
    [',', 0],
    [';', 0],
    ['\t', 0],
  ]);
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === '\n' || ch === '\r')) {
      if ([...counts.values()].some((n) => n > 0)) break;
    } else if (!quoted && counts.has(ch)) counts.set(ch, counts.get(ch)! + 1);
  }
  let best = ',';
  for (const [sep, n] of counts) if (n > counts.get(best)!) best = sep;
  return best;
}

/**
 * The file isn't UTF-8 (an old Excel saves Arabic as Windows-1256): its letters came out as the
 * replacement character, or with a zero byte between them (UTF-16). A stray one in a good file is
 * let through.
 */
export function hasUnreadableLetters(text: string): boolean {
  const bad = text.match(/[\uFFFD\u0000]/g)?.length ?? 0;
  return bad > 0 && bad * 100 > text.length;
}
