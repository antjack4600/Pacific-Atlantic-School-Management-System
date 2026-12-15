// Pacific Atlantic School Management System — finance CSV/XLSX export (approach A; additive).
//
// `financeToCsv`, `financeToXlsx`. FLAT SCALAR cells; NO nested cells (arrays/objects are not
// emitted as nested; nested is omitted; no JSON-in-cell). Union of keys (known finance columns
// first, then extra scalar keys, sorted). NO SECRETS (secret-named keys stripped; values never
// emitted). round money 2; no `-0`; NaN/Infinity not emitted; no `class_id` grade shape;
// grading untouched. NO PAYMENT PROCESSING; disbursement=not_processed; NO TAX;
// tax_withholding=not_calculated; NOT a legal/GAAP claim; no real-auth claim. Reuses ExcelJS
// (already a dependency; no new dep). Reconciliation output (flat summary fields) also exports.
//
// CSV RFC-4180 escaping; CRLF line endings; trailing CRLF. XLSX: one worksheet, header row,
// scalar cells; numbers numeric; Buffer output. Nothing here sends/pays/transfers anything.

import ExcelJS from 'exceljs';
import { round2 } from './finance.mjs';
import { DISBURSEMENT_NOT_PROCESSED, TAX_WITHHOLDING_NOT_CALCULATED } from './finance.mjs';

export const DISBURSEMENT = DISBURSEMENT_NOT_PROCESSED; // 'not_processed'
export const TAX_WITHHOLDING = TAX_WITHHOLDING_NOT_CALCULATED; // 'not_calculated'
export { DISBURSEMENT_NOT_PROCESSED, TAX_WITHHOLDING_NOT_CALCULATED };

// known finance columns first (app/finance.mjs shape; Task 3 + Task 4 additive); extra scalars appended.
export const FINANCE_COLUMNS = Object.freeze([
  'record_id', 'student_id', 'amount', 'type', 'category', 'term', 'note', 'recorded_at',
  'school_id', 'party_type', 'party_id', 'invoice_id', 'vendor_id', 'staff_id',
  'period', 'source', 'created_by', 'audit_id', 'account_tag', 'currency',
  'linked_attendance_id', 'disbursement', 'tax_withholding',
  // payroll-ish additive (flat scalar) when present
  'payroll_id', 'staff_name', 'pay_type', 'base_amount', 'hours', 'overtime_hours', 'overtime_rate',
  'regular_pay', 'overtime_pay', 'allowance_total', 'deduction_total', 'gross_pay', 'net_pay',
  'period_label', 'period_start', 'period_end', 'approval_status', 'approved_by', 'linked_attendance_ids',
  // reconciliation summary (flat scalar) when present
  'account', 'opening', 'closing', 'reconciling', 'balanced', 'source_net', 'ledger_net',
  'source_closing', 'ledger_closing', 'matched_count', 'unmatched_count',
]);

const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie|authorization/i;

function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function isScalar(v) { return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'; }

function round2safe(n) { const x = Number(n); if (!Number.isFinite(x)) return null; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; }

// flat scalar cell. null/undefined -> ''. non-finite number -> ''. nested (array/object) -> NOT emitted (empty). no secrets.
function cell(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') { const r = round2safe(v); return r === null ? '' : r; } // round money 2; no NaN/Infinity; no -0
  return ''; // no nested cells; arrays/objects not emitted
}

/** Ordered union of scalar keys across rows; secret keys removed; known columns first. */
export function financeColumns(rows) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && typeof r === 'object' && !Array.isArray(r)) : [];
  const seen = new Set(); const extra = [];
  for (const r of list) for (const k of Object.keys(r)) {
    if (SECRET_KEY_RE.test(k)) continue;
    if (!isScalar(r[k])) continue;        // only scalar keys produce columns
    if (!FINANCE_COLUMNS.includes(k) && !seen.has(k)) { seen.add(k); extra.push(k); }
  }
  const known = FINANCE_COLUMNS.filter((c) => list.some((r) => hasOwn(r, c) && isScalar(r[c]) && !SECRET_KEY_RE.test(c)));
  return [...known, ...extra.filter((k) => !known.includes(k)).sort()];
}

/** RFC-4180 CSV cell escaping. */
function csvEscape(v) { const s0 = v === true ? 'true' : v === false ? 'false' : String(v == null ? '' : v); const s = /^[=+\-@\t\r]/.test(s0) ? "'" + s0 : s0; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

/**
 * Flat scalar CSV. no nested cells; no secrets; round money 2. Empty -> header-less empty + CRLF.
 * @param {Array<object>} rows
 * @param {{columns?: string[]}} [opts]
 */
export function financeToCsv(rows, opts = {}) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && typeof r === 'object' && !Array.isArray(r)) : [];
  const columns = Array.isArray(opts.columns) && opts.columns.length ? opts.columns.filter((c) => !SECRET_KEY_RE.test(c)) : financeColumns(list);
  const out = [columns.map(csvEscape).join(',')];
  for (const r of list) out.push(columns.map((c) => csvEscape(cell(ownSafe(r, c)))).join(','));
  return out.join('\r\n') + '\r\n';
}

function ownSafe(o, k) { return hasOwn(o, k) ? o[k] : undefined; }

/**
 * Flat scalar XLSX (ExcelJS; no new dep). One worksheet; header row; scalar cells; no nested;
 * no secrets; round money 2. @returns {Promise<Buffer>}
 */
export async function financeToXlsx(rows, opts = {}) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && typeof r === 'object' && !Array.isArray(r)) : [];
  const columns = Array.isArray(opts.columns) && opts.columns.length ? opts.columns.filter((c) => !SECRET_KEY_RE.test(c)) : financeColumns(list);
  const sheetName = typeof opts.sheetName === 'string' && opts.sheetName.trim() ? opts.sheetName.trim().slice(0, 31) : 'Finance';
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Pacific Atlantic School Management System';
  const ws = wb.addWorksheet(sheetName);
  ws.columns = columns.map((header) => ({ header, key: header }));
  for (const r of list) {
    const row = {};
    for (const c of columns) { const v = cell(ownSafe(r, c)); row[c] = v; }
    ws.addRow(row);
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

/** Deep scrub: drop secret-named keys (incl `authorization`); no secret values; pure; no mutation. Fix round 1/5 finding #4. */
export function scrubFinance(value, depth = 0) {
  if (depth > 12) return null;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => scrubFinance(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (SECRET_KEY_RE.test(k) || k === '__proto__' || k === 'prototype' || k === 'constructor') continue; // no secrets; no `__proto__`
    Object.defineProperty(out, k, { value: scrubFinance(v, depth + 1), enumerable: true, writable: true, configurable: true });
  }
  return out;
}

// re-export money helper
export { round2 };
