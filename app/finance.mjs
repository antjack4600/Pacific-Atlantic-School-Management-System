// Finance management (local-first, approach A). Per-student charges/payments; credits/refunds;
// totals; aging; period; audit. ADDITIVE schema. NO payment processing; NO disbursement;
// NO bank transfer; NO tax; NO legal/GAAP claim; NO secrets; NO real-auth claim.
// Flat scalars; round money 2; NO negative amounts except explicit `credit`/`refund`.
// `school_id` optional (Task 1); `period` + audit; `created_by` server-side default 'local-admin';
// `audit_id` generated; `disbursement='not_processed'`; `tax_withholding='not_calculated'`.
// NOT full double-entry GL; NOT `class_id` grade shape; grading untouched.

import { ACCOUNT_TAGS, isValidAccountTag, byAccountTag } from './chart-of-accounts.mjs';
import { aging } from './finance-aging.mjs';
import { assertPeriodOpen, byPeriod, isPeriodOpen, PERIOD_STATUSES } from './finance-period.mjs';
import { createFinanceAudit } from './finance-audit.mjs';

export const FINANCE_TYPES = ['charge', 'payment', 'credit', 'refund'];

// re-export additive pieces
export { ACCOUNT_TAGS, isValidAccountTag, byAccountTag } from './chart-of-accounts.mjs';
export { aging, AGING_BUCKETS } from './finance-aging.mjs';
export { assertPeriodOpen, isPeriodOpen, byPeriod, PERIOD_STATUSES } from './finance-period.mjs';
export { createFinanceAudit } from './finance-audit.mjs';

export const DISBURSEMENT_NOT_PROCESSED = 'not_processed';
export const TAX_WITHHOLDING_NOT_CALCULATED = 'not_calculated';
export const DEFAULT_CREATED_BY = 'local-admin';
export const DEFAULT_CURRENCY = 'USD';

// secret-looking keys never produce output (unknown keys ignored; known keys are scalars)
const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie/i;

// charge +, payment -, credit -, refund +
const SIGN = Object.freeze({ charge: 1, payment: -1, credit: -1, refund: 1 });

const slugId = (value) => String(value ?? '')
 .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
 .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function own(o, k) { return hasOwn(o, k) ? o[k] : undefined; }

/** round money to 2 decimals; symmetric for negatives; no -0; throws on non-finite. */
export function round2(n) {
 const x = Number(n);
 if (!Number.isFinite(x)) throw new Error('invalid-argument: round2 requires a finite number');
 const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100;
 const signed = Math.sign(x) * r;
 return signed === 0 ? 0 : signed;
}

// safe round for aggregation over already-validated data (never throws)
function round2Safe(n) { const x = Number(n); if (!Number.isFinite(x)) return 0; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; }

function amountOf(r) { const n = Number(r && r.amount); return Number.isFinite(n) ? n : 0; }
function typeOf(r) { const t = r && typeof r.type === 'string' ? r.type.toLowerCase() : 'charge'; return FINANCE_TYPES.includes(t) ? t : 'charge'; }
function signedAmount(r) { return SIGN[typeOf(r)] * amountOf(r); }

/** optional flat-scalar string field; null/undefined -> def; rejects object/array (no nested cells); no secrets. */
function optString(value, def = '', field = 'field') {
 if (value == null) return def;
 if (typeof value === 'string') return value.trim();
 if (typeof value === 'number' || typeof value === 'boolean') return String(value); // flat scalar tolerated
 throw new Error(`invalid-argument: ${field} must be a flat scalar string`);
}

function newAuditId() { return `audit-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }

/**
 * @param {object} input
 *   existing: record_id?, student_id (required), amount (required finite), type?('charge'|'payment'|'credit'|'refund'),
 *     category?, term?, note?, recorded_at?
 *   additive optional flat scalars: school_id, party_type, party_id, invoice_id, vendor_id, staff_id,
 *     period, source, created_by, audit_id, account_tag, currency, linked_attendance_id,
 *     disbursement('not_processed'), tax_withholding('not_calculated')
 * @param {object} [opts] { closedPeriods?|closed_periods?|closed? } closed-period rejection (assertPeriodOpen)
 */
export function createFinanceRecord(input = {}, opts = {}) {
 const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};

 // student_id required (keep current; no party-only bypass here)
 const student_id = String(own(src, 'student_id') ?? '').trim();
 if (!student_id) throw new Error('invalid-argument: student_id required');
 if (typeof own(src, 'student_id') === 'object') throw new Error('invalid-argument: student_id must be a scalar');

 // amount required, finite, no NaN/Infinity, explicit; no string-NaN; no null->0
 const amountRaw = own(src, 'amount');
 if (amountRaw == null || amountRaw === '' || typeof amountRaw === 'boolean' || typeof amountRaw === 'object') {
  throw new Error('invalid-argument: amount must be a finite number');
 }
 const amount = Number(amountRaw);
 if (!Number.isFinite(amount)) throw new Error('invalid-argument: amount must be a finite number (NaN/Infinity rejected)');

 // explicit type; one of FINANCE_TYPES; no silent coercion of invalid types; default 'charge' when absent
 let type;
 const typeRaw = own(src, 'type');
 if (typeRaw == null) type = 'charge';
 else {
  if (typeof typeRaw !== 'string') throw new Error('invalid-argument: type must be one of ' + FINANCE_TYPES.join('|'));
  type = typeRaw.trim().toLowerCase();
  if (type === '') throw new Error('invalid-argument: type must be one of ' + FINANCE_TYPES.join('|') + ' (explicit; no silent default)');
 }
 if (!FINANCE_TYPES.includes(type)) throw new Error('invalid-argument: type must be one of ' + FINANCE_TYPES.join('|'));

 // NO negative amounts except explicit credit/refund
 if (amount < 0 && !(type === 'credit' || type === 'refund')) {
  throw new Error('invalid-argument: no negative amounts except credit/refund');
 }

 // account_tag optional; validate against ACCOUNT_TAGS
 const account_tag = optString(own(src, 'account_tag'), '', 'account_tag');
 if (account_tag && !ACCOUNT_TAGS.includes(account_tag)) throw new Error('invalid-argument: unknown account_tag');

 // honest no-payment / no-tax flags; cannot claim processing/tax
 const disbursementRaw = own(src, 'disbursement');
 if (disbursementRaw != null && disbursementRaw !== DISBURSEMENT_NOT_PROCESSED) throw new Error('invalid-argument: disbursement must be not_processed (no payment processing/disbursement/bank transfer)');
 const taxRaw = own(src, 'tax_withholding');
 if (taxRaw != null && taxRaw !== TAX_WITHHOLDING_NOT_CALCULATED) throw new Error('invalid-argument: tax_withholding must be not_calculated (no tax)');

 const period = optString(own(src, 'period'), '', 'period');
 const created_by = optString(own(src, 'created_by'), DEFAULT_CREATED_BY, 'created_by') || DEFAULT_CREATED_BY;

 // closed period rejected (no silent edit)
 const closedPeriods = (opts && (opts.closedPeriods ?? opts.closed_periods ?? opts.closed)) || [];
 assertPeriodOpen(period, closedPeriods);

 // no secrets in output; known keys only
 const record = {
  record_id: optString(own(src, 'record_id'), '', 'record_id') || `fin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  student_id,
  amount, // raw finite; round2 applied on outputs
  type,
  category: optString(own(src, 'category'), '', 'category'),
  term: optString(own(src, 'term'), '', 'term'),
  note: optString(own(src, 'note'), '', 'note'),
  recorded_at: (typeof own(src, 'recorded_at') === 'string' && own(src, 'recorded_at')) ? own(src, 'recorded_at') : new Date().toISOString(),

  // ---- additive optional (flat scalar; safe defaults) ----
  school_id: slugId(own(src, 'school_id')), // Task 1 school slug; missing -> '' safe default; no cross-school leak
  party_type: optString(own(src, 'party_type'), '', 'party_type'),
  party_id: optString(own(src, 'party_id'), '', 'party_id'),
  invoice_id: optString(own(src, 'invoice_id'), '', 'invoice_id'),
  vendor_id: optString(own(src, 'vendor_id'), '', 'vendor_id'),
  staff_id: optString(own(src, 'staff_id'), '', 'staff_id'),
  period,
  source: optString(own(src, 'source'), '', 'source'),
  created_by,
  audit_id: optString(own(src, 'audit_id'), '', 'audit_id') || newAuditId(),
  account_tag,
  currency: optString(own(src, 'currency'), DEFAULT_CURRENCY, 'currency') || DEFAULT_CURRENCY,
  linked_attendance_id: optString(own(src, 'linked_attendance_id'), '', 'linked_attendance_id'), // -> staff_attendance ref
  disbursement: DISBURSEMENT_NOT_PROCESSED,
  tax_withholding: TAX_WITHHOLDING_NOT_CALCULATED,
 };

 // belt-and-suspenders: never emit secret-named keys
 for (const k of Object.keys(record)) if (SECRET_KEY_RE.test(k)) delete record[k];

 return record;
}

// charge +, payment -, credit -, refund +. Balance per student. round2. Pure; no mutation.
export function studentBalance(student_id, records) {
 const list = Array.isArray(records) ? records : [];
 const sum = list
  .filter((r) => r && typeof r === 'object' && r.student_id === student_id)
  .reduce((s, r) => s + signedAmount(r), 0);
 return round2Safe(sum);
}

// keep existing shape { charged, paid, balance } + additive { credited, refunded }; round2. Pure.
export function totals(records) {
 const list = Array.isArray(records) ? records.filter((r) => r && typeof r === 'object') : [];
 let charged = 0; let paid = 0; let credited = 0; let refunded = 0;
 for (const r of list) {
  const a = amountOf(r);
  switch (typeOf(r)) {
   case 'charge': charged += a; break;
   case 'payment': paid += a; break;
   case 'credit': credited += a; break;
   case 'refund': refunded += a; break;
   default: charged += a;
  }
 }
 const chargedR = round2Safe(charged); const paidR = round2Safe(paid); const creditedR = round2Safe(credited); const refundedR = round2Safe(refunded);
 return {
  charged: chargedR,
  paid: paidR,
  balance: round2Safe(chargedR + refundedR - paidR - creditedR),
  credited: creditedR,
  refunded: refundedR,
 };
}
