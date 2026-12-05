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
import { safeDocId, checkReferencesSync, PARTY_TYPES } from './referential-integrity.mjs';

export const FINANCE_TYPES = ['charge', 'payment', 'credit', 'refund'];

// re-export additive pieces
export { ACCOUNT_TAGS, isValidAccountTag, byAccountTag } from './chart-of-accounts.mjs';
export { aging, AGING_BUCKETS } from './finance-aging.mjs';
export { assertPeriodOpen, isPeriodOpen, byPeriod, PERIOD_STATUSES } from './finance-period.mjs';
export { createFinanceAudit } from './finance-audit.mjs';
export { safeDocId, checkReferences, checkReferencesSync, PARTY_TYPES } from './referential-integrity.mjs';

export const DISBURSEMENT_NOT_PROCESSED = 'not_processed';
export const TAX_WITHHOLDING_NOT_CALCULATED = 'not_calculated';
// Task 5 short aliases (honest flags; no payment processing; no tax; no disbursement)
export const DISBURSEMENT = DISBURSEMENT_NOT_PROCESSED; // 'not_processed'
export const TAX_WITHHOLDING = TAX_WITHHOLDING_NOT_CALCULATED; // 'not_calculated'
export const DEFAULT_CREATED_BY = 'local-admin';
export const DEFAULT_CURRENCY = 'USD';

// secret-looking keys never produce output (unknown keys ignored; known keys are scalars)
const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie|authorization/i;

// charge +, payment -, credit -, refund +
const SIGN = Object.freeze({ charge: 1, payment: -1, credit: -1, refund: 1 });

const slugId = (value) => String(value ?? '')
 .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
 .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function safeOptionalId(v) { const s = optString(v ?? '', '', 'id'); return s === '' ? '' : safeDocId(s); }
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

 // student_id required (keep current; no party-only bypass here); safeDocId; no `__proto__`
 const student_idRaw = own(src, 'student_id');
 if (student_idRaw == null || student_idRaw === '' || typeof student_idRaw === 'object') throw new Error('invalid-argument: student_id required');
 const student_id = safeDocId(student_idRaw);
 if (!student_id) throw new Error('invalid-argument: student_id required');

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

 // party_type validated; no silent unknown
 const party_type = optString(own(src, 'party_type'), '', 'party_type');
 if (party_type !== '' && !PARTY_TYPES.includes(party_type)) throw new Error('invalid-argument: unknown party_type');

 // closed period rejected (no silent edit)
 const closedPeriods = (opts && (opts.closedPeriods ?? opts.closed_periods ?? opts.closed)) || [];
 assertPeriodOpen(period, closedPeriods);

 // no secrets in output; known keys only
 const record = {
  record_id: safeDocId(optString(own(src, 'record_id'), '', 'record_id') || `fin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
  student_id,
  amount, // raw finite; round2 applied on outputs
  type,
  category: optString(own(src, 'category'), '', 'category'),
  term: optString(own(src, 'term'), '', 'term'),
  note: optString(own(src, 'note'), '', 'note'),
  recorded_at: (typeof own(src, 'recorded_at') === 'string' && own(src, 'recorded_at')) ? own(src, 'recorded_at') : new Date().toISOString(),

  // ---- additive optional (flat scalar; safe defaults) ----
  school_id: safeOptionalId(own(src, 'school_id')), // Task 1 school slug; missing -> '' safe default; no cross-school leak; no __proto__
  party_type, // validated; no silent unknown
  party_id: safeOptionalId(optString(own(src, 'party_id'), '', 'party_id')),
  invoice_id: safeOptionalId(optString(own(src, 'invoice_id'), '', 'invoice_id')),
  vendor_id: safeOptionalId(optString(own(src, 'vendor_id'), '', 'vendor_id')),
  staff_id: safeOptionalId(optString(own(src, 'staff_id'), '', 'staff_id')),
  period,
  source: optString(own(src, 'source'), '', 'source'),
  created_by,
  audit_id: safeDocId(optString(own(src, 'audit_id'), '', 'audit_id') || newAuditId()),
  account_tag,
  currency: optString(own(src, 'currency'), DEFAULT_CURRENCY, 'currency') || DEFAULT_CURRENCY,
  linked_attendance_id: safeOptionalId(optString(own(src, 'linked_attendance_id'), '', 'linked_attendance_id')), // -> staff_attendance ref; safe id
  disbursement: DISBURSEMENT_NOT_PROCESSED,
  tax_withholding: TAX_WITHHOLDING_NOT_CALCULATED,
 };

 // no silent unknown when references are pre-resolved; no `__proto__`
 if (opts && (opts.references || opts.known || opts.requireReferences)) {
  const refs = checkReferencesSync('finance', record, { references: opts.references || opts.known || {}, batch: opts.batch, batchValid: opts.batchValid });
  if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 }

 // belt-and-suspenders: never emit secret-named keys; no `__proto__`
 for (const k of Object.keys(record)) if (SECRET_KEY_RE.test(k) || k === '__proto__' || k === 'prototype' || k === 'constructor') delete record[k];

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

// ===================== Task 4: expense + vendor (approach A additive; NO payment; no tax) =====================
// `createExpense` / `createVendor`. Flat scalars; round2 money; NO negative (no credit/refund here);
// NaN/Infinity rejected; no secrets; unknown fields rejected; `school_id` slug (Task1) '' default;
// `account_tag` allowlist (chart-of-accounts); `period=''`; `created_by='local-admin'`; `audit_id` generated;
// `disbursement='not_processed'`; `tax_withholding='not_calculated'`; NOT a payment; NO bank transfer; NOT GAAP.
// NO self approval: `approval_status='approved'` requires a DISTINCT `approved_by` (not created_by, not staff_id).
// NO `class_id`; no real-auth claim; no client role. `vendor_id` -> vendor ref. NOT full double-entry.

export const EXPENSE_FIELDS = Object.freeze(new Set([
 'expense_id', 'school_id', 'amount', 'currency', 'category', 'note', 'description', 'vendor_id', 'staff_id',
 'account_tag', 'period', 'source', 'created_by', 'audit_id', 'incurred_at', 'recorded_at',
 'disbursement', 'tax_withholding', 'approval_status', 'approved_by',
]));
export const VENDOR_FIELDS = Object.freeze(new Set([
 'vendor_id', 'name', 'school_id', 'email', 'contact', 'address', 'note', 'category',
 'created_at', 'updated_at', 'created_by',
]));
export const PAYROLL_APPROVAL_STATUSES = Object.freeze(['draft', 'pending', 'approved', 'rejected']);

/** @param {object} input amount (required finite >=0; round2), ...additive flat scalars. NO payment. */
export function createExpense(input = {}, opts = {}) {
 const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};
 if (input === null || typeof input !== 'object' || Array.isArray(input)) throw new Error('invalid-argument: expense input must be a flat object');
 for (const key of Object.keys(src)) {
  if (SECRET_KEY_RE.test(key)) throw new Error(`invalid-argument: secret field not allowed: ${key}`);
  if (!EXPENSE_FIELDS.has(key)) throw new Error(`invalid-argument: unknown field: ${key}`);
  const v = src[key];
  if (!(v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) throw new Error(`invalid-argument: field ${key} must be a flat scalar`); // no nested cells
 }

 // amount required, finite, no NaN/Infinity, NO negative (no credit/refund expense); round2
 const amountRaw = own(src, 'amount');
 if (amountRaw == null || amountRaw === '' || typeof amountRaw === 'boolean' || typeof amountRaw === 'object') throw new Error('invalid-argument: amount must be a finite number');
 const amountNum = Number(amountRaw);
 if (!Number.isFinite(amountNum)) throw new Error('invalid-argument: amount must be a finite number (NaN/Infinity rejected)');
 if (amountNum < 0) throw new Error('invalid-argument: no negative amounts (expense; no negative except credit/refund in finance)');
 const amount = round2(amountNum);

 // honest no-payment / no-tax; cannot claim processing
 const disbursementRaw = own(src, 'disbursement');
 if (disbursementRaw != null && disbursementRaw !== DISBURSEMENT_NOT_PROCESSED) throw new Error('invalid-argument: disbursement must be not_processed (no payment processing/disbursement/bank transfer)');
 const taxRaw = own(src, 'tax_withholding');
 if (taxRaw != null && taxRaw !== TAX_WITHHOLDING_NOT_CALCULATED) throw new Error('invalid-argument: tax_withholding must be not_calculated (no tax)');

 const account_tag = optString(own(src, 'account_tag'), '', 'account_tag');
 if (account_tag && !ACCOUNT_TAGS.includes(account_tag)) throw new Error('invalid-argument: unknown account_tag');

 // approval; NO self approval
 const approval_status = own(src, 'approval_status') == null || own(src, 'approval_status') === '' ? 'pending' : String(own(src, 'approval_status')).trim();
 if (!PAYROLL_APPROVAL_STATUSES.includes(approval_status)) throw new Error(`invalid-argument: approval_status must be one of ${PAYROLL_APPROVAL_STATUSES.join('|')}`);
 const created_by = optString(own(src, 'created_by'), DEFAULT_CREATED_BY, 'created_by') || DEFAULT_CREATED_BY;
 const approved_by = optString(own(src, 'approved_by'), '', 'approved_by');
 if (approval_status === 'approved') {
  if (!approved_by) throw new Error('invalid-argument: approval_status=approved requires approved_by (no self approval)');
  if (approved_by === created_by) throw new Error('permission-denied: no self approval (approved_by === created_by)');
  if (approved_by === optString(own(src, 'staff_id'), '', 'staff_id')) throw new Error('permission-denied: no self approval (approved_by === staff_id)');
 }

 const school_id = safeOptionalId(own(src, 'school_id'));
 const period = optString(own(src, 'period'), '', 'period');
 assertPeriodOpen(period, (opts && (opts.closedPeriods ?? opts.closed_periods ?? opts.closed)) || []); // closed period no silent edit
 const incurred = own(src, 'incurred_at') ?? own(src, 'recorded_at');
 const incurred_at = (typeof incurred === 'string' && incurred.trim()) ? incurred.trim() : new Date().toISOString();

 const expense_id = safeDocId(optString(own(src, 'expense_id'), '', 'expense_id') || `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
 const audit_id = safeDocId(optString(own(src, 'audit_id'), '', 'audit_id') || newAuditId());
 const rec = {
  expense_id,
  school_id, amount, currency: optString(own(src, 'currency'), DEFAULT_CURRENCY, 'currency') || DEFAULT_CURRENCY,
  category: optString(own(src, 'category'), '', 'category'),
  note: optString(own(src, 'note') ?? own(src, 'description'), '', 'note'),
  vendor_id: safeOptionalId(optString(own(src, 'vendor_id'), '', 'vendor_id')), // -> vendor ref; no payment
  staff_id: safeOptionalId(optString(own(src, 'staff_id'), '', 'staff_id')),
  account_tag, period, source: optString(own(src, 'source'), '', 'source'),
  created_by, audit_id,
  incurred_at, approval_status,
  ...(approved_by ? { approved_by } : {}),
  disbursement: DISBURSEMENT_NOT_PROCESSED, tax_withholding: TAX_WITHHOLDING_NOT_CALCULATED,
 };
 // no silent unknown when references pre-resolved
 if (opts && (opts.references || opts.known || opts.requireReferences)) {
  const refs = checkReferencesSync('expenses', rec, { references: opts.references || opts.known || {}, batch: opts.batch, batchValid: opts.batchValid });
  if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 }
 // Task 3 audit (app/finance-audit.mjs createFinanceAudit); no secrets; no payment/tax
 rec.audit = createFinanceAudit({ audit_id, school_id, entity: 'expense', entity_id: expense_id, action: 'create', actor: created_by, at: incurred_at, after: rec });
 for (const k of Object.keys(rec)) if (SECRET_KEY_RE.test(k)) delete rec[k]; // never emit secrets
 return rec;
}

/** @param {object} input name (required), vendor_id?, school_id?, email?, contact?, address?, note?, category?, ... NO payment; no secrets. */
export function createVendor(input = {}) {
 const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};
 if (input === null || typeof input !== 'object' || Array.isArray(input)) throw new Error('invalid-argument: vendor input must be a flat object');
 for (const key of Object.keys(src)) {
  if (SECRET_KEY_RE.test(key)) throw new Error(`invalid-argument: secret field not allowed: ${key}`);
  if (!VENDOR_FIELDS.has(key)) throw new Error(`invalid-argument: unknown field: ${key}`);
  const v = src[key];
  if (!(v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) throw new Error(`invalid-argument: field ${key} must be a flat scalar`); // no nested cells
 }
 const name = own(src, 'name');
 if (typeof name !== 'string' || name.trim().length === 0) throw new Error('invalid-argument: name required');
 const vendorName = name.trim();
 const explicitId = own(src, 'vendor_id');
 const vendor_id = safeDocId(typeof explicitId === 'string' && explicitId.trim() ? explicitId : vendorName);
 if (!vendor_id) throw new Error('invalid-argument: vendor_id could not be derived');
 const school_id = safeOptionalId(own(src, 'school_id'));
 const emailRaw = own(src, 'email');
 const email = (typeof emailRaw === 'string' && emailRaw.trim()) ? emailRaw.trim().toLowerCase() : '';
 const created_at = (typeof own(src, 'created_at') === 'string' && own(src, 'created_at').trim()) ? own(src, 'created_at').trim() : new Date().toISOString();
 const updated_at = (typeof own(src, 'updated_at') === 'string' && own(src, 'updated_at').trim()) ? own(src, 'updated_at').trim() : created_at;
 const rec = {
  vendor_id, name: vendorName, school_id,
  ...(email ? { email } : {}),
  ...(optString(own(src, 'contact'), '', 'contact') ? { contact: optString(own(src, 'contact'), '', 'contact') } : {}),
  ...(optString(own(src, 'address'), '', 'address') ? { address: optString(own(src, 'address'), '', 'address') } : {}),
  ...(optString(own(src, 'note'), '', 'note') ? { note: optString(own(src, 'note'), '', 'note') } : {}),
  ...(optString(own(src, 'category'), '', 'category') ? { category: optString(own(src, 'category'), '', 'category') } : {}),
  created_at, updated_at,
  created_by: optString(own(src, 'created_by'), DEFAULT_CREATED_BY, 'created_by') || DEFAULT_CREATED_BY,
  // NO payment; NO disbursement; NO tax; NO secrets
 };
 for (const k of Object.keys(rec)) if (SECRET_KEY_RE.test(k)) delete rec[k];
 return rec;
}
