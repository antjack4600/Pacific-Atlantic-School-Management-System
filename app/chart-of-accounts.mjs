// Pacific Atlantic School Management System — chart-of-accounts TAGS (approach A; NOT full double-entry GL).
//
// Account tags are flat-scalar labels on finance records. NOT a legal/GAAP chart of
// accounts; NOT double-entry; NOT a tax mapping; NO payment processing. No secrets.
// `byAccountTag` groups records by `account_tag` and sums (pure; round2).

// required tags (additive; extra tags not needed). Empty/untagged grouped under ''.
export const ACCOUNT_TAGS = Object.freeze([
 'cash',
 'bank',
 'accounts_receivable',
 'accounts_payable',
 'tuition_revenue',
 'fees_revenue',
 'expense_salary',
 'expense_supplies',
 'expense_books',
 'expense_facilities',
 'deferred_revenue',
 'restricted_fund',
 'unrestricted_fund',
]);

export const UNTAGGED_ACCOUNT = '';

export function isValidAccountTag(tag) {
 return typeof tag === 'string' && ACCOUNT_TAGS.includes(tag);
}

// finance types mirror app/finance.mjs (kept local to avoid module cycles; same values)
const CHARGE = 'charge'; const PAYMENT = 'payment'; const CREDIT = 'credit'; const REFUND = 'refund';
const round2 = (n) => { const x = Number(n); if (!Number.isFinite(x)) return 0; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; };

function amountOf(r) { const n = Number(r && r.amount); return Number.isFinite(n) ? n : 0; }
function typeOf(r) { const t = r && typeof r.type === 'string' ? r.type.toLowerCase() : CHARGE; return t === PAYMENT || t === CREDIT || t === REFUND ? t : CHARGE; }

/** Signed contribution to balance: charge +, payment -, credit -, refund +. */
export function signedAmount(r) {
 const a = amountOf(r);
 switch (typeOf(r)) { case PAYMENT: return -a; case CREDIT: return -a; case REFUND: return a; default: return a; }
}

function summarize(list) {
 let charged = 0; let paid = 0; let credited = 0; let refunded = 0;
 for (const r of list) {
  const a = amountOf(r);
  switch (typeOf(r)) { case CHARGE: charged += a; break; case PAYMENT: paid += a; break; case CREDIT: credited += a; break; case REFUND: refunded += a; break; default: charged += a; }
 }
 const chargedR = round2(charged); const paidR = round2(paid); const creditedR = round2(credited); const refundedR = round2(refunded);
 return { charged: chargedR, paid: paidR, credited: creditedR, refunded: refundedR, balance: round2(chargedR + refundedR - paidR - creditedR), count: list.length };
}

/**
 * Group records by `account_tag`; per-tag totals (`charged,paid,credited,refunded,balance,count`).
 * Untagged -> ''. Pure; no mutation; round2. NOT a ledger; NOT GAAP.
 */
export function byAccountTag(records) {
 const list = Array.isArray(records) ? records.filter((r) => r && typeof r === 'object') : [];
 const groups = new Map();
 for (const r of list) {
  const tag = typeof r.account_tag === 'string' ? r.account_tag.trim() : '';
  if (!groups.has(tag)) groups.set(tag, []);
  groups.get(tag).push(r);
 }
 const out = {};
 for (const [tag, items] of groups) out[tag === '' ? UNTAGGED_ACCOUNT : tag] = summarize(items);
 return out;
}
