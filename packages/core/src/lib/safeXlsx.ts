import * as XLSX from "xlsx";

/**
 * Defensive spreadsheet boundary.
 *
 * SheetJS before 0.20.3 is affected by prototype pollution (GHSA-4r6h-8v6p-xvw6)
 * and ReDoS (GHSA-5pgg-2g8v-p4x9). Parsing here assumes the patched package and
 * still refuses oversized workbooks, formula/HTML/VBA parsing, and object keys
 * that would walk the prototype chain. Exports prefix formula-like text so a
 * cell a user typed cannot run when the workbook is opened in Excel.
 */

/**
 * SheetJS rewrites a header of `__proto__` / `constructor` / `prototype` to a
 * suffixed name such as `__proto___NaN` instead of assigning through the
 * prototype. Drop both the raw names and those rewritten forms.
 */
const DANGEROUS_KEY = /^(?:__proto__|constructor|prototype)(?:$|_)/i;
/** Excel treats these leading characters as formulas, even inside an xlsx string cell. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function positiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/** Max spreadsheet upload accepted for server-side parsing (bytes). Override via XLSX_MAX_BYTES. */
export const XLSX_MAX_BYTES = positiveInt(process.env.XLSX_MAX_BYTES, 10 * 1024 * 1024);

/** Max used rows per sheet. Override via XLSX_MAX_ROWS. */
export const XLSX_MAX_ROWS = positiveInt(process.env.XLSX_MAX_ROWS, 50_000);

/** Max used columns per sheet. Override via XLSX_MAX_COLS. */
export const XLSX_MAX_COLS = positiveInt(process.env.XLSX_MAX_COLS, 512);

export type SafeReadOptions = {
  /** Keep template formulas. Off by default so uploaded workbooks are data, not code. */
  cellFormula?: boolean;
  /** Keep cell styles when rewriting a workbook in place. */
  cellStyles?: boolean;
};

function asBytes(data: Buffer | Uint8Array | ArrayBuffer): Uint8Array {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return data;
}

export function assertWorkbookLimits(
  workbook: XLSX.WorkBook,
  maxRows = XLSX_MAX_ROWS,
  maxCols = XLSX_MAX_COLS,
): void {
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const ref = sheet?.["!ref"];
    if (!ref) continue;
    const range = XLSX.utils.decode_range(ref);
    const rows = range.e.r - range.s.r + 1;
    const cols = range.e.c - range.s.c + 1;
    if (rows > maxRows) {
      throw new Error(`Spreadsheet has too many rows (max ${maxRows})`);
    }
    if (cols > maxCols) {
      throw new Error(`Spreadsheet has too many columns (max ${maxCols})`);
    }
  }
}

/**
 * Parse an uploaded workbook. Size is checked before SheetJS sees the bytes.
 * Formulas, HTML, and VBA stay off unless the caller is preserving a template.
 */
export function safeReadWorkbook(
  data: Buffer | Uint8Array | ArrayBuffer,
  options: SafeReadOptions = {},
): XLSX.WorkBook {
  const bytes = asBytes(data);
  if (!bytes || bytes.length === 0) throw new Error("Spreadsheet is empty");
  if (bytes.length > XLSX_MAX_BYTES) {
    throw new Error(`Spreadsheet too large (max ${Math.round(XLSX_MAX_BYTES / 1024 / 1024)} MB)`);
  }
  const workbook = XLSX.read(bytes, {
    type: "buffer",
    cellFormula: options.cellFormula === true,
    cellHTML: false,
    bookVBA: false,
    cellStyles: options.cellStyles === true,
    dense: false,
  });
  assertWorkbookLimits(workbook);
  return workbook;
}

function sanitizeRowObject<T>(row: T): T {
  if (!row || typeof row !== "object" || Array.isArray(row)) return row;
  const clean: Record<string, unknown> = {};
  for (const key of Object.keys(row as Record<string, unknown>)) {
    if (DANGEROUS_KEY.test(key)) continue;
    clean[key] = (row as Record<string, unknown>)[key];
  }
  return clean as T;
}

/** sheet_to_json that drops prototype-chain keys and enforces the row cap. */
export function safeSheetToJson<T = Record<string, unknown>>(
  sheet: XLSX.WorkSheet,
  opts?: XLSX.Sheet2JSONOpts,
): T[] {
  const rows = XLSX.utils.sheet_to_json<T>(sheet, opts);
  if (rows.length > XLSX_MAX_ROWS) {
    throw new Error(`Spreadsheet has too many rows (max ${XLSX_MAX_ROWS})`);
  }
  if (opts && (opts.header === 1 || typeof opts.header === "number")) return rows;
  return rows.map((row) => sanitizeRowObject(row));
}

/** Prefix formula-like text so Excel stores it as text. Numbers and other types pass through. */
export function sanitizeExportValue(value: unknown): unknown {
  if (typeof value !== "string" || value.length === 0) return value;
  if (FORMULA_PREFIX.test(value)) return `'${value}`;
  return value;
}

export function sanitizeExportRows(rows: unknown[][]): unknown[][] {
  return rows.map((row) => row.map((cell) => sanitizeExportValue(cell)));
}

export function safeAoaToSheet(rows: unknown[][]): XLSX.WorkSheet {
  return XLSX.utils.aoa_to_sheet(sanitizeExportRows(rows));
}
