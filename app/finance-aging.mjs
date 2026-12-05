// Pacific Atlantic School Management System — accounts-receivable aging (approach A; pure).
//
// Buckets net contributions by AGE of `recorded_at` relative to `asOf`. NOT due-date
// aging (no due_date in schema); NOT GAAP; NOT a legal claim; NOT payment processing.
// Signed: charge +, payment -, credit -, refund +. No double counting:
// `total` == sum of buckets. round2. Pure; no mutation. Flat scalars.
//
// Buckets (days since recorded_at; future/today -> 'current'):
//   current: age <= 0 ; '1-30': 1..30 ; '31-60': 31..60 ; '61-90': 61..90 ; '90+': >90
// invalid/missing recorded_at -> 'current'. asOf accepts Date | ISO string | ms.

export const AGING_BUCKETS = Object.freeze(['current', '1-30', '31-60', '61-90', '90+']);
const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (n) => { const x = Number(n); if (!Number.isFinite(x)) return 0; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; };

function amountOf(r) { const n = Number(r && r.amount); return Number.isFinite(n) ? n : 0; }
function typeOf(r) { const t = r && typeof r.type === 'string' ? r.type.toLowerCase() : 'charge'; return t === 'payment' || t === 'credit' || t === 'refund' ? t : 'charge'; }
function signedAmount(r) { const a = amountOf(r); switch (typeOf(r)) { case 'payment': return -a; case 'credit': return -a; case 'refund': return a; default: return a; } }

function toMs(v, fallback) {
 if (v instanceof Date) { const t = v.getTime(); return Number.isNaN(t) ? fallback : t; }
 if (typeof v === 'number' && Number.isFinite(v)) return v;
 if (typeof v === 'string' && v) { const t = Date.parse(v); return Number.isNaN(t) ? fallback : t; }
 return fallback;
}

function bucketFor(ageDays) {
 if (!Number.isFinite(ageDays) || ageDays <= 0) return 'current';
 if (ageDays <= 30) return '1-30';
 if (ageDays <= 60) return '31-60';
 if (ageDays <= 90) return '61-90';
 return '90+';
}

function emptyBuckets() { return { current: 0, '1-30': 0, '31-60': 0, '61-90': 0, '90+': 0 }; }

/**
 * Aging of finance records.
 * @param {Array} records
 * @param {Date|string|number} [asOf] reference "now"; default new Date()
 * @param {object} [opts] { perStudent?: boolean }
 * @returns {{as_of:string, buckets:object, total:number, ...bucketSpread, per_student?:object}}
 */
export function aging(records, asOf = new Date(), opts = {}) {
 const list = Array.isArray(records) ? records.filter((r) => r && typeof r === 'object') : [];
 const asOfMs = toMs(asOf, Date.now());
 const buckets = emptyBuckets();

 for (const r of list) {
  const recMs = toMs(r.recorded_at, asOfMs); // missing/invalid -> age 0 -> current
  const ageDays = Math.floor((asOfMs - recMs) / DAY_MS);
  buckets[bucketFor(ageDays)] += signedAmount(r);
 }

 for (const k of AGING_BUCKETS) buckets[k] = round2(buckets[k]);
 const total = round2(AGING_BUCKETS.reduce((s, k) => s + buckets[k], 0));
 const spread = { ...buckets };

 const out = {
  as_of: new Date(asOfMs).toISOString(),
  buckets: { ...buckets },
  ...spread, // also expose buckets at top level for convenience
  total,
 };

 if (opts && opts.perStudent) {
  const per = {};
  const ids = new Set(list.map((r) => (typeof r.student_id === 'string' ? r.student_id : '')));
  for (const id of ids) {
   per[id] = aging(list.filter((r) => (typeof r.student_id === 'string' ? r.student_id : '') === id), asOfMs, {});
   delete per[id].per_student;
  }
  out.per_student = per;
 }

 return out;
}

/** Convenience: aging for a single student. */
export function agingForStudent(student_id, records, asOf = new Date()) {
 const list = Array.isArray(records) ? records.filter((r) => r && r.student_id === student_id) : [];
 return aging(list, asOf);
}
