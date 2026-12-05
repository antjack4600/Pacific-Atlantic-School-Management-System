// Pacific Atlantic School Management System — accounting period (approach A; pure + persistence helpers).
//
// `period` is a flat-scalar label (e.g. '2026-12', '2026-Q1', '2026'). Missing -> ''.
// CLOSED PERIOD: no silent edit. `assertPeriodOpen(period, closedPeriods)` throws
// if the period is closed. `closedPeriods` accepts:
//   - array/Set of period strings, or
//   - array of { period, status:'closed'|'open' }, or
//   - object { periodKey: 'closed', ... }, or { closed: [...] }.
// `byPeriod` groups records by `period` and sums. Pure; no mutation; round2.
// NO tax; NO payment; NO disbursement; NOT GAAP.
//
// Persisted `periods` collection records `{ period, status }`, `status` in PERIOD_STATUSES.
// `loadClosedPeriods(db)` loads persisted closed set; `createPeriod`/`setPeriodStatus` validate.

import { safeDocId } from './referential-integrity.mjs';

export const PERIOD_STATUSES = Object.freeze(['open', 'closed']);
export const CLOSED = 'closed';
export const OPEN = 'open';
export const MISSING_PERIOD = '';
export const PERIODS_COLLECTION = 'periods';

const round2 = (n) => { const x = Number(n); if (!Number.isFinite(x)) return 0; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; };

function amountOf(r) { const n = Number(r && r.amount); return Number.isFinite(n) ? n : 0; }
function typeOf(r) { const t = r && typeof r.type === 'string' ? r.type.toLowerCase() : 'charge'; return t === 'payment' || t === 'credit' || t === 'refund' ? t : 'charge'; }

function periodKey(p) { return typeof p === 'string' ? p.trim() : (p == null ? '' : String(p).trim()); }

/** Normalize a period label; missing/invalid -> ''. */
export function normalizePeriod(p) { return periodKey(p); }

function collectClosed(closedPeriods) {
 const closed = new Set();
 if (!closedPeriods) return closed;
 if (closedPeriods instanceof Set) { for (const v of closedPeriods) addClosed(closed, v); return closed; }
 if (Array.isArray(closedPeriods)) { for (const v of closedPeriods) addClosed(closed, v); return closed; }
 if (typeof closedPeriods === 'object') {
  if (Array.isArray(closedPeriods.closed)) { for (const v of closedPeriods.closed) addClosed(closed, v); }
  if (typeof closedPeriods.closed === 'string') addClosed(closed, closedPeriods.closed);
  if (closedPeriods.period != null && String(closedPeriods.status || '').toLowerCase() === CLOSED) closed.add(periodKey(closedPeriods.period));
  for (const [k, v] of Object.entries(closedPeriods)) {
   if (k === 'closed' || k === 'period' || k === 'status') continue;
   if (String(v).toLowerCase() === CLOSED) closed.add(periodKey(k));
  }
 }
 return closed;
}

function addClosed(closed, v) {
 if (v == null) return;
 if (typeof v === 'string') { closed.add(periodKey(v)); return; }
 if (typeof v === 'object') {
  if (v.period != null && String(v.status || CLOSED).toLowerCase() === CLOSED) closed.add(periodKey(v.period));
  else if (v.period != null && v.status == null) closed.add(periodKey(v.period)); // {period} treated as closed list entry
 }
}

/** true if `period` is NOT in the closed set. */
export function isPeriodOpen(period, closedPeriods = []) {
 return !collectClosed(closedPeriods).has(periodKey(period));
}

/**
 * Throw if `period` is closed. Returns true when open. No silent edit of closed periods.
 * @param {string} period
 * @param {Array|Set|object} closedPeriods closed list / status records
 */
export function assertPeriodOpen(period, closedPeriods = []) {
 if (!isPeriodOpen(period, closedPeriods)) throw new Error(`period closed: ${periodKey(period)} (no silent edit; closed period rejected)`);
 return true;
}

/**
 * Load persisted closed-period set from `periods`. `status` in PERIOD_STATUSES; closed -> rejected.
 */
export async function loadClosedPeriods(db) {
 const closed = new Set();
 try {
  if (db && typeof db.collection === 'function') {
   const snap = await db.collection(PERIODS_COLLECTION).get();
   for (const d of (snap && Array.isArray(snap.docs) ? snap.docs : [])) {
    const data = (d && typeof d.data === 'function' ? d.data() : d) || {};
    const period = periodKey(data.period ?? data.period_id ?? (d && d.id));
    const status = String(data.status ?? data.period_status ?? CLOSED).toLowerCase();
    if (period !== '' && status === CLOSED) closed.add(period);
    // no silent unknown status; only `closed` closes; PERIOD_STATUSES checked on write
   }
  }
 } catch { /* empty db */ }
 return [...closed].sort();
}

/** Build a period record. `status` in PERIOD_STATUSES; safe id; no `__proto__`; no silent unknown. */
export function createPeriod(input = {}) {
 const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};
 const periodRaw = periodKey(src.period ?? src.period_id ?? '');
 if (periodRaw === '__proto__') throw new Error('invalid-argument: unsafe period `__proto__`');
 const period = periodRaw === MISSING_PERIOD ? MISSING_PERIOD : safeDocId(periodRaw); // safe; no `__proto__`; no `a/b`; no `..`; `period=''` stays missing
 const status = String(src.status ?? src.period_status ?? OPEN).toLowerCase();
 if (!PERIOD_STATUSES.includes(status)) throw new Error(`invalid-argument: status must be ${PERIOD_STATUSES.join('|')}`);
 return {
  period,
  period_id: period,
  status,
  school_id: src.school_id == null || String(src.school_id).trim() === '' ? '' : safeDocId(src.school_id),
  updated_at: typeof src.updated_at === 'string' && src.updated_at ? src.updated_at : new Date().toISOString(),
 };
}

/** Return a NEW period record with `status` set; `status` in PERIOD_STATUSES. */
export function setPeriodStatus(periodRecord, status, opts = {}) {
 const base = periodRecord && typeof periodRecord === 'object' ? periodRecord : {};
 const next = String(status ?? '').toLowerCase();
 if (!PERIOD_STATUSES.includes(next)) throw new Error(`invalid-argument: status must be ${PERIOD_STATUSES.join('|')}`);
 return createPeriod({ ...base, period: base.period ?? base.period_id ?? opts.period ?? '', status: next, school_id: base.school_id ?? opts.school_id ?? '' });
}

/** Throw if closed; used by createFinanceRecord. */
export function assertRecordPeriodOpen(record, closedPeriods) { return assertPeriodOpen(record && record.period, closedPeriods); }

function summarize(list) {
 let charged = 0; let paid = 0; let credited = 0; let refunded = 0;
 for (const r of list) {
  const a = amountOf(r);
  switch (typeOf(r)) { case 'charge': charged += a; break; case 'payment': paid += a; break; case 'credit': credited += a; break; case 'refund': refunded += a; break; default: charged += a; }
 }
 const chargedR = round2(charged); const paidR = round2(paid); const creditedR = round2(credited); const refundedR = round2(refunded);
 return { charged: chargedR, paid: paidR, credited: creditedR, refunded: refundedR, balance: round2(chargedR + refundedR - paidR - creditedR), count: list.length };
}

/**
 * Group records by `period` (missing -> ''); per-period totals. Pure; round2.
 */
export function byPeriod(records) {
 const list = Array.isArray(records) ? records.filter((r) => r && typeof r === 'object') : [];
 const groups = new Map();
 for (const r of list) {
  const key = periodKey(r.period);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(r);
 }
 const out = {};
 for (const [key, items] of groups) out[key] = summarize(items);
 return out;
}
