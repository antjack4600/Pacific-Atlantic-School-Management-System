// Pacific Atlantic School Management System — reconciliation view (approach A; pure).
//
// `reconcile({account,opening,closing,sourceLines,ledgerLines,period_start,period_end})
//   -> { matched, unmatched, reconciling, balanced }`.
//
// Reconciles an external SOURCE against the internal LEDGER for one account + period:
//  - NO DOUBLE COUNTING. Each line on a side is used at most once. A source line and its
//    matching ledger line are the SAME movement counted ONCE (source + ledger are NOT summed
//    together). `matched` pairs source<->ledger; `unmatched` lists lines on either side with
//    no counterpart. `matched.length + unmatched(side=X).length == total X lines`.
//  - NOT FORCED TO ZERO. `reconciling` is the REAL unexplained difference:
//       reconciling = round2( round2(closing - ledgerClosing) + round2(ledgerClosing - sourceClosing) )
//    where sourceClosing = round2(opening + sourceNet), ledgerClosing = round2(opening + ledgerNet).
//    `balanced` is honest: reconciling===0 AND sourceNet===ledgerNet AND stated closing===computed
//    closing AND no unmatched lines. We never clamp `reconciling` to 0 and never hide unmatched.
//  - Matching: (1) explicit id match (id/record_id/reference/match_id/source_id/transaction_id
//    non-empty equal); (2) signedAmount + account match. Greedy; no line reused.
//  - Signed contribution (matches app/finance.mjs + app/chart-of-accounts.mjs): charge +, payment -,
//    credit -, refund +. Flat scalars; round money 2; no -0; NaN/Infinity rejected;
//    NO NEGATIVE line amounts except `credit`/`refund`. opening/closing balances may be any sign.
//  - Period scoping (inclusive; date-only period_end -> end of day): lines with a date outside
//    [period_start, period_end] are excluded. Lines with no date are kept.
//  - Account scoping: `account`; lines with an explicit different `account`/`account_tag` excluded.
//  - NO SECRETS (secret-named keys scrubbed; values never echoed). Flat scalar output.
//  - NO TAX; tax_withholding='not_calculated'. NO PAYMENT PROCESSING; disbursement='not_processed';
//    NO disbursement/bank transfer; NOT a legal/GAAP reconciliation; NOT full double-entry;
//    no real-auth claim; no `class_id` grade; grading untouched.

import { round2 } from './finance.mjs';

export const DISBURSEMENT_NOT_PROCESSED = 'not_processed';
export const TAX_WITHHOLDING_NOT_CALCULATED = 'not_calculated';
// short aliases
export const DISBURSEMENT = DISBURSEMENT_NOT_PROCESSED;
export const TAX_WITHHOLDING = TAX_WITHHOLDING_NOT_CALCULATED;

export const FINANCE_TYPES = ['charge', 'payment', 'credit', 'refund'];
const SIGN = Object.freeze({ charge: 1, payment: -1, credit: -1, refund: 1 });
const TYPE_FIELDS = ['type', 'kind', 'finance_type', 'record_type'];
const ID_FIELDS = ['id', 'record_id', 'reference', 'match_id', 'source_id', 'transaction_id', 'ref'];
const ACCOUNT_FIELDS = ['account', 'account_tag', 'account_id'];
const DATE_FIELDS = ['recorded_at', 'date', 'timestamp', 'taken_at', 'at', 'effective_at', 'period_date'];
const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie|authorization/i;

const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;

function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function own(o, k) { return hasOwn(o, k) ? o[k] : undefined; }
function isScalar(v) { return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'; }
function normAccount(v) { return (v == null ? '' : String(v)).trim().toLowerCase(); }
function normKey(v) { return (v == null ? '' : String(v)).trim(); }

// ---- money ----
function round2safe(n) { const x = Number(n); if (!Number.isFinite(x)) return 0; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; }

/** Require a finite number; reject NaN/Infinity/strings-that-aren't-numbers. */
function reqFinite(value, field) {
  if (value == null || value === '' || typeof value === 'boolean' || typeof value === 'object') throw new Error(`invalid-argument: ${field} must be a finite number`);
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`invalid-argument: ${field} must be a finite number (NaN/Infinity rejected)`);
  return n;
}

function lineType(line) {
  for (const f of TYPE_FIELDS) { const v = own(line, f); if (typeof v === 'string' && v.trim()) { const t = v.trim().toLowerCase(); if (FINANCE_TYPES.includes(t)) return t; } }
  return null;
}

/**
 * Signed amount contribution of a reconciliation line. Finance `type` semantics when present;
 * source lines with no type default `+amount`. NO NEGATIVE amounts except `credit`/`refund`.
 */
function lineSignedAmount(line) {
  if (!line || typeof line !== 'object') return 0;
  const rawV = own(line, 'amount') ?? own(line, 'value') ?? 0;
  if (rawV == null || rawV === '' || typeof rawV === 'boolean' || typeof rawV === 'object') throw new Error('invalid-argument: line amount must be a finite number');
  const raw = Number(rawV);
  if (!Number.isFinite(raw)) throw new Error('invalid-argument: line amount must be a finite number (NaN/Infinity rejected)');
  const type = lineType(line) || 'charge';
  if (raw < 0 && type !== 'credit' && type !== 'refund') throw new Error('invalid-argument: no negative amounts except credit/refund');
  // matches app/finance.signedAmount + app/chart-of-accounts.signedAmount EXACTLY: SIGN[type] * raw (NO Math.abs).
  // no-negative already enforced above (negative only `credit`/`refund`); non-negative + `type` is the common case.
  return SIGN[type] * raw;
}

function lineAccount(line) { for (const f of ACCOUNT_FIELDS) { const v = own(line, f); if (v != null && String(v).trim() !== '') return normAccount(v); } return ''; }
function lineId(line) { for (const f of ID_FIELDS) { const v = own(line, f); if (v != null && String(v).trim() !== '') return normKey(v); } return ''; }
function lineDate(line) { for (const f of DATE_FIELDS) { const v = own(line, f); if (typeof v === 'string' && v.trim()) return v.trim(); if (typeof v === 'number' && Number.isFinite(v)) return v; } return null; }

// ---- period ----
function parseBound(v, isEnd) {
  if (v == null || String(v).trim() === '') return null;
  const s = String(v).trim();
  let t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  if (isEnd && /^\d{4}-\d{2}-\d{2}$/.test(s)) t += DAY_MS - 1; // date-only end -> inclusive end-of-day
  return t;
}

function inPeriod(line, pStart, pEnd) {
  if (pStart == null && pEnd == null) return true;
  const d = lineDate(line);
  if (d == null) return true; // no date -> keep
  const t = typeof d === 'number' ? d : Date.parse(d);
  if (!Number.isFinite(t)) return true; // unparseable -> keep (not silently dropped)
  if (pStart != null && t < pStart) return false;
  if (pEnd != null && t > pEnd) return false;
  return true;
}

// ---- flat scalar + secret scrub ----
/** Flat-scalar summary of a line for `unmatched`. No secrets. No nested cells. */
function lineSummary(line) {
  const out = {};
  if (!line || typeof line !== 'object') return out;
  for (const [k, v] of Object.entries(line)) {
    if (SECRET_KEY_RE.test(k)) continue;
    if (isScalar(v)) out[k] = v;
    // no nested cells; nested values omitted
  }
  return out;
}

// ---- matching (greedy, no line reused; no double count) ----
function matchKeyAmount(signed, account) { return `${round2safe(signed)}|${account}`; }

function takeMatch(pool, predicate) {
  for (let i = 0; i < pool.length; i++) { if (predicate(pool[i])) return pool.splice(i, 1)[0]; }
  return null;
}

/**
 * Reconcile an external source against the internal ledger for one account + period.
 * @param {object} input
 *   account (string; account scoping key),
 *   opening (finite number; balance before period; default 0; any sign),
 *   closing (finite number; stated balance after period; default 0; any sign),
 *   sourceLines (external lines; flat scalars; amount + optional type/account/id/date),
 *   ledgerLines (internal finance lines; flat scalars; app/finance shape; amount + type + account/account_tag/id + recorded_at),
 *   period_start, period_end (inclusive ISO/date; date-only end -> end of day)
 * @returns {{matched:object[], unmatched:object[], reconciling:number, balanced:boolean,
 *   account:string, period_start:string, period_end:string, opening:number, closing:number,
 *   opening_balance:number, closing_balance:number, source_net:number, ledger_net:number,
 *   source_closing:number, ledger_closing:number, source_diff:number, ledger_diff:number,
 *   source_count:number, ledger_count:number, matched_count:number, unmatched_count:number,
 *   matched_ids:string[], unmatched_ids:string[], disbursement:string, tax_withholding:string, no_payment:boolean}}
 */
export function reconcile(input = {}) {
  const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};

  const account = normAccount(own(src, 'account'));
  const period_start = normKey(own(src, 'period_start'));
  const period_end = normKey(own(src, 'period_end'));

  const openingRaw = own(src, 'opening') ?? own(src, 'opening_balance') ?? 0;
  const closingRaw = own(src, 'closing') ?? own(src, 'closing_balance') ?? 0;
  const opening = round2(reqFinite(openingRaw, 'opening'));
  const closing = round2(reqFinite(closingRaw, 'closing'));

  const sourceAll = (Array.isArray(own(src, 'sourceLines')) ? own(src, 'sourceLines') : (Array.isArray(own(src, 'source_lines')) ? own(src, 'source_lines') : []));
  const ledgerAll = (Array.isArray(own(src, 'ledgerLines')) ? own(src, 'ledgerLines') : (Array.isArray(own(src, 'ledger_lines')) ? own(src, 'ledger_lines') : []));

  const pStart = parseBound(period_start, false);
  const pEnd = parseBound(period_end, true);

  const acctMatch = (line) => { const a = lineAccount(line); return a === '' || account === '' || a === account; };

  // filtered, validated working copies (no mutation of inputs)
  const source = sourceAll.filter((l) => l && typeof l === 'object').filter((l) => acctMatch(l)).filter((l) => inPeriod(l, pStart, pEnd))
    .map((l, i) => ({ line: l, origIndex: i, signed: lineSignedAmount(l), id: lineId(l), account: lineAccount(l) || account, matched: false }));
  const ledger = ledgerAll.filter((l) => l && typeof l === 'object').filter((l) => acctMatch(l)).filter((l) => inPeriod(l, pStart, pEnd))
    .map((l, i) => ({ line: l, origIndex: i, signed: lineSignedAmount(l), id: lineId(l), account: lineAccount(l) || account, matched: false }));

  const matched = [];

  // ---- Pass 1: explicit id match (no line reused) ----
  const ledgerPool1 = ledger.filter((x) => !x.matched);
  for (const s of source) {
    if (s.matched || !s.id) continue;
    const m = takeMatch(ledgerPool1, (l) => !l.matched && l.id && l.id === s.id);
    if (m) { s.matched = true; m.matched = true; matched.push(pair(s, m)); }
  }

  // ---- Pass 2: signedAmount + account match (no line reused; no double count) ----
  const ledgerPool2 = ledger.filter((x) => !x.matched);
  for (const s of source) {
    if (s.matched) continue;
    const key = matchKeyAmount(s.signed, s.account);
    const m = takeMatch(ledgerPool2, (l) => !l.matched && matchKeyAmount(l.signed, l.account) === key);
    if (m) { s.matched = true; m.matched = true; matched.push(pair(s, m)); }
  }

  // ---- unmatched (side-tagged; flat scalar; no secrets) ----
  const unmatched = [];
  for (const s of source) if (!s.matched) unmatched.push(unmatch('source', s));
  for (const l of ledger) if (!l.matched) unmatched.push(unmatch('ledger', l));

  // ---- totals (NO double count; matched counted once on each side independently) ----
  const sourceNet = round2safe(source.reduce((sum, s) => sum + s.signed, 0));
  const ledgerNet = round2safe(ledger.reduce((sum, l) => sum + l.signed, 0));
  const sourceClosing = round2(opening + sourceNet);
  const ledgerClosing = round2(opening + ledgerNet);

  // ---- reconciling difference; NOT forced to zero ----
  const sourceDiff = round2(closing - sourceClosing);
  const ledgerDiff = round2(closing - ledgerClosing);
  const sourceVsLedger = round2(ledgerClosing - sourceClosing);
  const reconciling = round2(round2(closing - ledgerClosing) + round2(ledgerClosing - sourceClosing)); // honest total; not clamped

  const noUnmatched = unmatched.length === 0;
  const balanced = reconciling === 0 && round2(sourceClosing - ledgerClosing) === 0 && sourceDiff === 0 && ledgerDiff === 0 && noUnmatched;

  return {
    account,
    period_start, period_end,
    opening, closing,
    opening_balance: opening, closing_balance: closing,
    matched, unmatched,
    matched_count: matched.length, unmatched_count: unmatched.length,
    matched_ids: matched.map((m) => m.id).filter(Boolean),
    unmatched_ids: unmatched.map((u) => u.id).filter(Boolean),
    source_count: source.length, ledger_count: ledger.length,
    source_net: sourceNet, ledger_net: ledgerNet,
    source_closing: sourceClosing, ledger_closing: ledgerClosing,
    source_diff: sourceDiff, ledger_diff: ledgerDiff, source_vs_ledger: sourceVsLedger,
    reconciling, balanced,
    // honest: no payment processing / no disbursement / no bank transfer / no tax / no legal-GAAP
    disbursement: DISBURSEMENT_NOT_PROCESSED,
    tax_withholding: TAX_WITHHOLDING_NOT_CALCULATED,
    no_payment: true,
    not_gaap: true,
  };
}

function pair(s, l) {
  return {
    id: l.id || s.id || '',
    source_id: s.id || '',
    ledger_id: l.id || '',
    amount: round2safe(s.signed),
    account: l.account || s.account || '',
  };
}

function unmatch(side, x) {
  return {
    side,
    id: x.id || '',
    amount: round2safe(Math.abs(Number(x.line?.amount ?? 0)) || 0), // raw magnitude; signed below
    signed_amount: round2safe(x.signed),
    account: x.account || '',
    line: lineSummary(x.line),
  };
}

// re-export money helper for callers
export { round2 };
