/**
 * Pure spreadsheet export utilities (Hebrew UTF-8 CSV + OOXML .xlsx)
 * with mandatory spreadsheet formula injection prevention (CWE-1236).
 */

export type SpreadsheetCellValue = string | number | boolean | null | undefined;

export interface SpreadsheetSheet {
  readonly name: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly SpreadsheetCellValue[])[];
  readonly totalsRow?: readonly SpreadsheetCellValue[];
}

const FORMULA_LEADING_PATTERN = /^[\t\r\n ]*[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel Injection)
 * by prefixing potentially executable strings with a leading apostrophe (').
 * Pure numbers remain numeric so Excel totals still work safely.
 */
export function sanitizeSpreadsheetText(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (FORMULA_LEADING_PATTERN.test(normalized)) {
    return `'${normalized}`;
  }
  return normalized;
}

export function sanitizeSpreadsheetCell(value: SpreadsheetCellValue): string | number {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'כן' : 'לא';
  }
  return sanitizeSpreadsheetText(String(value));
}

function csvEscapeCell(value: SpreadsheetCellValue): string {
  const safe = sanitizeSpreadsheetCell(value);
  const str = String(safe);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates a Hebrew-compatible UTF-8 BOM CSV string with formula injection protection.
 */
export function buildCsvContent(
  headers: readonly string[],
  rows: readonly (readonly SpreadsheetCellValue[])[],
  totalsRow?: readonly SpreadsheetCellValue[],
): string {
  const allRows: (readonly SpreadsheetCellValue[])[] = [
    headers,
    ...rows,
    ...(totalsRow ? [totalsRow] : []),
  ];
  return '\uFEFF' + allRows.map((row) => row.map(csvEscapeCell).join(',')).join('\n');
}

/* --------------------------------------------------------------------------
 * Pure TypeScript OOXML (.xlsx) Multi-Sheet Generator (Zero Dependencies)
 * Supports UTF-8 Hebrew text, RTL sheet views (rightToLeft="1"),
 * bold headers & totals, auto column widths, and formula injection safety.
 * ------------------------------------------------------------------------*/

function stripXmlControlChars(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const isIllegal =
      (code >= 0x00 && code <= 0x08) ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f);
    if (!isIllegal) {
      out += text[i];
    }
  }
  return out;
}

function xmlEscape(text: string): string {
  return stripXmlControlChars(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(name: string, fallbackIndex: number, used: Set<string>): string {
  const cleaned = name
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
  let candidate = cleaned || `גיליון ${fallbackIndex}`;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    const tag = ` (${suffix})`;
    candidate = `${candidate.slice(0, 31 - tag.length)}${tag}`;
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function columnLetter(colIndex: number): string {
  let index = colIndex + 1;
  let result = '';
  while (index > 0) {
    const rem = (index - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    index = Math.floor((index - 1) / 26);
  }
  return result;
}

function buildWorksheetXml(sheet: SpreadsheetSheet): string {
  const allRows: {readonly cells: readonly SpreadsheetCellValue[]; readonly styleId: number}[] = [
    {cells: sheet.headers, styleId: 1},
    ...sheet.rows.map((cells) => ({cells, styleId: 0})),
    ...(sheet.totalsRow ? [{cells: sheet.totalsRow, styleId: 2}] : []),
  ];

  const colCount = Math.max(
    sheet.headers.length,
    ...sheet.rows.map((r) => r.length),
    sheet.totalsRow?.length ?? 0,
    1,
  );

  // Estimate column widths safely
  const colWidths = Array.from({length: colCount}, (_, colIdx) => {
    let maxLen = 10;
    for (const row of allRows) {
      const val = row.cells[colIdx];
      if (val !== null && val !== undefined) {
        const len = String(val).length + 3;
        if (len > maxLen) maxLen = len;
      }
    }
    return Math.min(Math.max(maxLen, 12), 42);
  });

  const colsXml = colWidths
    .map((width, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`)
    .join('');

  const rowsXml = allRows
    .map((row, rowIdx) => {
      const rNum = rowIdx + 1;
      const cellsXml = row.cells
        .map((rawVal, colIdx) => {
          const ref = `${columnLetter(colIdx)}${rNum}`;
          const safe = sanitizeSpreadsheetCell(rawVal);
          if (typeof safe === 'number') {
            return `<c r="${ref}" s="${row.styleId}"><v>${safe}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr" s="${row.styleId}"><is><t xml:space="preserve">${xmlEscape(safe)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="20"/>' +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

// Standard IEEE 802.3 CRC32 table for ZIP archive entries
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createStoredZip(entries: readonly {readonly path: string; readonly content: string}[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const dataBytes = encoder.encode(entry.content);
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // General purpose bit flag (UTF-8)
    lv.setUint16(8, 0, true); // Compression method: 0 = STORE
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5821, true); // Mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5821, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let pos = 0;
  for (const part of localParts) {
    output.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    output.set(part, pos);
    pos += part.length;
  }
  output.set(eocd, pos);
  return output;
}

/**
 * Generates a valid multi-sheet OOXML (.xlsx) workbook binary as Uint8Array.
 */
export function buildXlsxWorkbookBytes(sheets: readonly SpreadsheetSheet[]): Uint8Array {
  const safeSheets = sheets.length > 0 ? sheets : [{name: 'דוח', headers: ['אין נתונים'], rows: []}];
  const usedNames = new Set<string>();
  const normalizedSheets = safeSheets.map((sheet, idx) => ({
    ...sheet,
    safeName: sanitizeSheetName(sheet.name, idx + 1, usedNames),
    sheetId: idx + 1,
  }));

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    normalizedSheets
      .map(
        (s) =>
          `<Override PartName="/xl/worksheets/sheet${s.sheetId}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
      )
      .join('') +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    normalizedSheets
      .map(
        (s) =>
          `<sheet name="${xmlEscape(s.safeName)}" sheetId="${s.sheetId}" r:id="rId${s.sheetId}"/>`,
      )
      .join('') +
    '</sheets>' +
    '</workbook>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    normalizedSheets
      .map(
        (s) =>
          `<Relationship Id="rId${s.sheetId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.sheetId}.xml"/>`,
      )
      .join('') +
    `<Relationship Id="rId${normalizedSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  // Style 0 = normal, Style 1 = bold header with light gray fill, Style 2 = bold totals row
  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2">' +
    '<font><sz val="11"/><name val="Arial"/></font>' +
    '<font><b/><sz val="11"/><name val="Arial"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left/><right/><top style="thin"><color rgb="FF64748B"/></top><bottom style="thin"><color rgb="FF64748B"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="3">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>' +
    '</cellXfs>' +
    '</styleSheet>';

  const zipEntries = [
    {path: '[Content_Types].xml', content: contentTypesXml},
    {path: '_rels/.rels', content: rootRelsXml},
    {path: 'xl/workbook.xml', content: workbookXml},
    {path: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml},
    {path: 'xl/styles.xml', content: stylesXml},
    ...normalizedSheets.map((sheet) => ({
      path: `xl/worksheets/sheet${sheet.sheetId}.xml`,
      content: buildWorksheetXml(sheet),
    })),
  ];

  return createStoredZip(zipEntries);
}
