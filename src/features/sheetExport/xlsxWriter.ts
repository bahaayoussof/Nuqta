import { strToU8, zipSync } from 'fflate';

/**
 * A small .xlsx writer for the notebook export (owner, Dec 25): only what the export uses. Each
 * sheet has a coloured header row that stays in place while scrolling, filter buttons on it,
 * fitted column widths, and cells that are real numbers, real dates or text (text is never read
 * as a formula). Arabic sheets open right to left. The parts are plain SpreadsheetML zipped with
 * fflate (pure JS, no native code).
 */

export type CellKind = 'text' | 'wrap' | 'money' | 'count' | 'date';
export type CellTone = 'received' | 'paid' | null;

export type Cell =
  | null
  | { kind: 'text'; value: string }
  /** An amount in minor units (piasters). */
  | { kind: 'money'; minor: number | bigint; tone: CellTone }
  | { kind: 'count'; value: number }
  /** `YYYY-MM-DD`. */
  | { kind: 'date'; iso: string };

export interface SheetColumn {
  header: string;
  kind: CellKind;
}

export interface WorkbookSheet {
  name: string;
  columns: readonly SheetColumn[];
  rows: readonly (readonly Cell[])[];
  /** A last row in bold on a light background (the People tab's totals). */
  total?: readonly Cell[];
}

export interface WorkbookOptions {
  rtl: boolean;
  /** Excel number format for dates, such as `dd/mm/yyyy`. */
  dateFormat: string;
}

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Text safe inside XML: escaped, without the control characters XML can't hold. */
export function xmlText(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** `0` → `A`, `25` → `Z`, `26` → `AA`. */
export function columnLetter(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Excel's day number for a calendar date (the 1900 system). */
export function excelSerial(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000);
}

/** `12550` → `125.5`, exact for any number of piasters. */
function amountValue(minor: number | bigint): string {
  const n = BigInt(minor);
  const negative = n < 0n;
  const abs = negative ? -n : n;
  const cents = abs % 100n;
  const text = `${abs / 100n}${cents === 0n ? '' : `.${String(cents).padStart(2, '0')}`}`;
  return (negative ? '-' : '') + text.replace(/(\.\d)0$/, '$1');
}

/** Sheet names: at most 31 characters, none of `[]:*?/\`. */
function sheetName(name: string): string {
  return name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31);
}

// Styles: a fixed set of fonts and fills, and the cell formats built from them on demand.
const COLORS = { text: 'FF0F172A', received: 'FF15793A', paid: 'FFC62828', white: 'FFFFFFFF' };
const FONTS = [
  { bold: false, color: COLORS.text },
  { bold: true, color: COLORS.white },
  { bold: false, color: COLORS.received },
  { bold: false, color: COLORS.paid },
  { bold: true, color: COLORS.text },
  { bold: true, color: COLORS.received },
  { bold: true, color: COLORS.paid },
];
const FILL_HEADER = 2;
const FILL_TOTAL = 3;
const FMT = { whole: 164, decimal: 165, date: 166 };

interface Xf {
  font: number;
  fill: number;
  numFmt: number;
  align: 'left' | 'right';
  wrap: boolean;
}

class Styles {
  private xfs: Xf[] = [{ font: 0, fill: 0, numFmt: 0, align: 'left', wrap: false }];
  private index = new Map<string, number>();

  constructor(private readonly dateFormat: string) {}

  id(xf: Xf): number {
    const key = JSON.stringify(xf);
    let i = this.index.get(key);
    if (i === undefined) {
      i = this.xfs.length;
      this.xfs.push(xf);
      this.index.set(key, i);
    }
    return i;
  }

  xml(): string {
    const fonts = FONTS.map(
      (f) =>
        `<font>${f.bold ? '<b/>' : ''}<sz val="12"/><color rgb="${f.color}"/><name val="Arial"/><family val="2"/></font>`,
    ).join('');
    const fills =
      '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFF1F4F8"/><bgColor indexed="64"/></patternFill></fill>';
    const xfs = this.xfs
      .map(
        (x) =>
          `<xf numFmtId="${x.numFmt}" fontId="${x.font}" fillId="${x.fill}" borderId="0" xfId="0"` +
          `${x.numFmt ? ' applyNumberFormat="1"' : ''}${x.font ? ' applyFont="1"' : ''}${x.fill ? ' applyFill="1"' : ''}` +
          ` applyAlignment="1"><alignment horizontal="${x.align}" vertical="center" indent="1"${x.wrap ? ' wrapText="1"' : ''}/></xf>`,
      )
      .join('');
    return (
      XML +
      `<styleSheet xmlns="${NS}">` +
      `<numFmts count="3"><numFmt numFmtId="${FMT.whole}" formatCode="#,##0"/>` +
      `<numFmt numFmtId="${FMT.decimal}" formatCode="#,##0.00"/>` +
      `<numFmt numFmtId="${FMT.date}" formatCode="${xmlText(this.dateFormat)}"/></numFmts>` +
      `<fonts count="${FONTS.length}">${fonts}</fonts>` +
      `<fills count="4">${fills}</fills>` +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${xfs}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    );
  }
}

/** How wide a column's text reads, in Excel's character units. */
function textWidth(text: string): number {
  return Math.max(...text.split('\n').map((line) => line.length));
}

function cellText(cell: Cell): string {
  if (!cell) return '';
  switch (cell.kind) {
    case 'text':
      return cell.value;
    case 'money':
      return Number(BigInt(cell.minor) / 100n).toLocaleString('en') + '.00';
    case 'count':
      return String(cell.value);
    case 'date':
      return '00/00/0000';
  }
}

function sheetXml(sheet: WorkbookSheet, first: boolean, options: WorkbookOptions, styles: Styles) {
  const lastCol = columnLetter(sheet.columns.length - 1);
  const rowCount = 1 + sheet.rows.length + (sheet.total ? 1 : 0);
  // Text sits on the side it starts reading from; numbers and dates sit under their headers, on
  // the same side (owner, Dec 25): the start in Arabic, the right in English, as numbers do there.
  const align = (kind: CellKind): Xf['align'] =>
    options.rtl ? 'right' : kind === 'text' || kind === 'wrap' ? 'left' : 'right';

  const widths = sheet.columns.map((column, i) => {
    const longest = Math.max(
      textWidth(column.header) + 4, // room for the filter button
      ...[...sheet.rows, ...(sheet.total ? [sheet.total] : [])].map((r) =>
        textWidth(cellText(r[i] ?? null)),
      ),
    );
    const cap = column.kind === 'wrap' ? 40 : 30;
    return Math.min(cap, Math.max(10, Math.ceil(longest * 1.15) + 2));
  });

  const cellXml = (ref: string, cell: Cell, column: SheetColumn, total: boolean): string => {
    if (!cell) {
      return total
        ? `<c r="${ref}" s="${styles.id({ font: 4, fill: FILL_TOTAL, numFmt: 0, align: align(column.kind), wrap: false })}"/>`
        : '';
    }
    const base = {
      fill: total ? FILL_TOTAL : 0,
      align: align(column.kind),
      wrap: column.kind === 'wrap',
    };
    switch (cell.kind) {
      case 'text': {
        const s = styles.id({ ...base, font: total ? 4 : 0, numFmt: 0 });
        const space = /^\s|\s$|\n/.test(cell.value) ? ' xml:space="preserve"' : '';
        return `<c r="${ref}" s="${s}" t="inlineStr"><is><t${space}>${xmlText(cell.value)}</t></is></c>`;
      }
      case 'money': {
        const font =
          cell.tone === 'received'
            ? total
              ? 5
              : 2
            : cell.tone === 'paid'
              ? total
                ? 6
                : 3
              : total
                ? 4
                : 0;
        const whole = BigInt(cell.minor) % 100n === 0n;
        const s = styles.id({ ...base, font, numFmt: whole ? FMT.whole : FMT.decimal });
        return `<c r="${ref}" s="${s}"><v>${amountValue(cell.minor)}</v></c>`;
      }
      case 'count': {
        const s = styles.id({ ...base, font: total ? 4 : 0, numFmt: FMT.whole });
        return `<c r="${ref}" s="${s}"><v>${cell.value}</v></c>`;
      }
      case 'date': {
        const s = styles.id({ ...base, font: total ? 4 : 0, numFmt: FMT.date });
        return `<c r="${ref}" s="${s}"><v>${excelSerial(cell.iso)}</v></c>`;
      }
    }
  };

  const header = sheet.columns
    .map((column, i) => {
      const s = styles.id({
        font: 1,
        fill: FILL_HEADER,
        numFmt: 0,
        align: align(column.kind),
        wrap: false,
      });
      return `<c r="${columnLetter(i)}1" s="${s}" t="inlineStr"><is><t>${xmlText(column.header)}</t></is></c>`;
    })
    .join('');
  const body = [
    ...sheet.rows.map((r) => [r, false] as const),
    ...(sheet.total ? [[sheet.total, true] as const] : []),
  ]
    .map(([cells, total], n) => {
      const r = n + 2;
      const inner = sheet.columns
        .map((c, i) => cellXml(`${columnLetter(i)}${r}`, cells[i] ?? null, c, total))
        .join('');
      return `<row r="${r}">${inner}</row>`;
    })
    .join('');
  const filterEnd = 1 + sheet.rows.length;

  return {
    xml:
      XML +
      `<worksheet xmlns="${NS}" xmlns:r="${REL_NS}">` +
      // Printed, a tab fits the page's width.
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      `<dimension ref="A1:${lastCol}${rowCount}"/>` +
      `<sheetViews><sheetView workbookViewId="0"${options.rtl ? ' rightToLeft="1"' : ''}${first ? ' tabSelected="1"' : ''}>` +
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
      '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="22" customHeight="1"/>' +
      `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
      `<sheetData><row r="1" ht="30" customHeight="1">${header}</row>${body}</sheetData>` +
      `<autoFilter ref="A1:${lastCol}${filterEnd}"/>` +
      '<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
      '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
      '</worksheet>',
    filterRef: `$A$1:$${lastCol}$${filterEnd}`,
  };
}

/** The whole workbook as the bytes of an .xlsx file. */
export function buildWorkbook(
  sheets: readonly WorkbookSheet[],
  options: WorkbookOptions,
): Uint8Array {
  const styles = new Styles(options.dateFormat);
  const parts = sheets.map((s, i) => ({
    name: sheetName(s.name),
    ...sheetXml(s, i === 0, options, styles),
  }));

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      XML +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        parts
          .map(
            (_, i) =>
              `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join('') +
        '</Types>',
    ),
    '_rels/.rels': strToU8(
      XML +
        `<Relationships xmlns="${PKG_REL}"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      XML +
        `<workbook xmlns="${NS}" xmlns:r="${REL_NS}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>` +
        parts
          .map((p, i) => `<sheet name="${xmlText(p.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
          .join('') +
        '</sheets><definedNames>' +
        parts
          .map(
            (p, i) =>
              `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xmlText(p.name.replace(/'/g, "''"))}'!${p.filterRef}</definedName>`,
          )
          .join('') +
        '</definedNames></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      XML +
        `<Relationships xmlns="${PKG_REL}">` +
        parts
          .map(
            (_, i) =>
              `<Relationship Id="rId${i + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
          )
          .join('') +
        `<Relationship Id="rId${parts.length + 1}" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`,
    ),
  };
  parts.forEach((p, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(p.xml);
  });
  // Styles last: the sheets above register the cell formats they use.
  files['xl/styles.xml'] = strToU8(styles.xml());
  return zipSync(files, { level: 6 });
}
