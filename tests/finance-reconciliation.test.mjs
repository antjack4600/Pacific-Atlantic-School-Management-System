// Task 5 — reconciliation view (pure). NO double counting; NOT forced to zero; unmatched reported;
// NO tax; NO payment; NO disbursement; flat scalars; round money 2; no negative except credit/refund.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile } from '../app/finance-reconciliation.mjs';

const PERIOD = { period_start: '2026-12-01', period_end: '2026-12-31' };

// ---------- interface shape ----------

test('reconcile returns {matched,unmatched,reconciling,balanced} + honest no-payment/no-tax', () => {
  const r = reconcile({ account: 'cash', opening: 100, closing: 150, sourceLines: [], ledgerLines: [], ...PERIOD });
  for (const k of ['matched', 'unmatched', 'reconciling', 'balanced']) assert.ok(Object.prototype.hasOwnProperty.call(r, k), `has ${k}`);
  assert.ok(Array.isArray(r.matched));
  assert.ok(Array.isArray(r.unmatched));
  assert.equal(typeof r.reconciling, 'number');
  assert.equal(typeof r.balanced, 'boolean');
  // honest flags; no tax; no payment; no disbursement; no bank transfer; no legal/GAAP claim
  assert.equal(r.disbursement, 'not_processed');
  assert.equal(r.tax_withholding, 'not_calculated');
  assert.equal(r.account, 'cash');
  assert.equal(r.period_start, '2026-12-01');
  assert.equal(r.period_end, '2026-12-31');
  assert.ok(!('payment' in r) && !('payment_processed' in r) && !('disburse' in r));
  assert.ok(!('tax' in r) && !('tax_amount' in r) && !('withholding' in r));
});

// ---------- reconciliation no double count ----------

test('reconciliation no double count: matching source+ledger line counted once; movement not summed twice', () => {
  const r = reconcile({
    account: 'cash', opening: 100, closing: 150, ...PERIOD,
    sourceLines: [{ id: 's1', amount: 50, account: 'cash', recorded_at: '2026-12-05' }],
    ledgerLines: [{ id: 's1', record_id: 's1', amount: 50, type: 'charge', account: 'cash', recorded_at: '2026-12-05' }],
  });
  assert.equal(r.matched.length, 1, 'one match, not two');
  assert.equal(r.unmatched.length, 0);
  // movement counted ONCE, not source+ledger double counted
  assert.equal(r.source_net, 50);
  assert.equal(r.ledger_net, 50);
  assert.equal(r.source_closing, 150);
  assert.equal(r.ledger_closing, 150);
  assert.equal(r.reconciling, 0);
  assert.equal(r.balanced, true);
});

test('reconciliation no double count: duplicate id within a side cannot match twice (each line matched at most once)', () => {
  const r = reconcile({
    account: 'cash', opening: 0, closing: 100, ...PERIOD,
    sourceLines: [{ id: 'x', amount: 50, account: 'cash' }],
    ledgerLines: [
      { id: 'x', amount: 50, type: 'charge', account: 'cash' },
      { id: 'x', amount: 50, type: 'charge', account: 'cash' },
    ],
  });
  // one source can satisfy at most one ledger; the extra ledger is unmatched
  assert.equal(r.matched.length, 1);
  assert.equal(r.unmatched.filter((u) => u.side === 'ledger').length, 1);
  assert.equal(r.balanced, false);
});

test('reconciliation no double count: matched line not ALSO listed as unmatched', () => {
  const r = reconcile({
    account: 'cash', opening: 100, closing: 150, ...PERIOD,
    sourceLines: [{ id: 's1', amount: 50, account: 'cash' }],
    ledgerLines: [{ id: 's1', amount: 50, type: 'charge', account: 'cash' }],
  });
  const ids = new Set();
  for (const m of r.matched) { ids.add(`source:${m.source_id}`); ids.add(`ledger:${m.ledger_id}`); }
  for (const u of r.unmatched) assert.ok(!ids.has(`${u.side}:${u.id}`), 'a matched line is not unmatched');
  assert.equal(r.matched.length + r.unmatched.filter((u) => u.side === 'source').length, r.source_count);
  assert.equal(r.matched.length + r.unmatched.filter((u) => u.side === 'ledger').length, r.ledger_count);
});

// ---------- perfect match balanced ----------

test('balanced=true only when source==ledger==stated closing and nothing unmatched; NOT forced to zero', () => {
  const balanced = reconcile({
    account: 'cash', opening: 100, closing: 150, ...PERIOD,
    sourceLines: [{ id: 's1', amount: 50, account: 'cash' }],
    ledgerLines: [{ id: 's1', amount: 50, type: 'charge', account: 'cash' }],
  });
  assert.equal(balanced.balanced, true);
  assert.equal(balanced.reconciling, 0);

  // stated closing wrong -> NOT forced to zero; reconciling reports the real difference
  const offByStated = reconcile({
    account: 'cash', opening: 100, closing: 999, ...PERIOD,
    sourceLines: [{ id: 's1', amount: 50, account: 'cash' }],
    ledgerLines: [{ id: 's1', amount: 50, type: 'charge', account: 'cash' }],
  });
  assert.equal(offByStated.balanced, false);
  assert.notEqual(offByStated.reconciling, 0);
  assert.equal(offByStated.reconciling, 849); // 999 - 150, no clamping
});

// ---------- unmatched ----------

test('unmatched: source line with no ledger match reported; NOT forced to zero; balanced=false', () => {
  const r = reconcile({
    account: 'cash', opening: 100, closing: 150, ...PERIOD,
    sourceLines: [{ id: 's1', amount: 50, account: 'cash' }, { id: 's2', amount: 10, account: 'cash' }],
    ledgerLines: [{ id: 's1', amount: 50, type: 'charge', account: 'cash' }],
  });
  assert.equal(r.matched.length, 1);
  assert.ok(r.unmatched.length >= 1, 'unmatched reported');
  const extra = r.unmatched.find((u) => u.side === 'source' && u.id === 's2');
  assert.ok(extra, 'extra source line unmatched');
  assert.equal(extra.amount, 10);
  assert.equal(r.balanced, false);
  assert.notEqual(r.reconciling, 0);
});

test('unmatched: ledger line with no source match reported; NOT forced to zero; balanced=false', () => {
  const r = reconcile({
    account: 'cash', opening: 100, closing: 160, ...PERIOD,
    sourceLines: [{ id: 's1', amount: 50, account: 'cash' }],
    ledgerLines: [{ id: 's1', amount: 50, type: 'charge', account: 'cash' }, { id: 'l9', amount: 10, type: 'charge', account: 'cash' }],
  });
  const extra = r.unmatched.find((u) => u.side === 'ledger' && u.id === 'l9');
  assert.ok(extra, 'extra ledger line unmatched');
  assert.equal(extra.amount, 10);
  assert.equal(r.balanced, false);
  assert.notEqual(r.reconciling, 0);
});

test('no forced zero: reconciling is a real number, not clamped; balanced is honest', () => {
  const r = reconcile({ account: 'cash', opening: 100, closing: 137.5, sourceLines: [], ledgerLines: [], ...PERIOD });
  assert.equal(r.reconciling, 37.5);
  assert.equal(r.balanced, false);
  assert.equal(r.matched.length, 0);
  assert.equal(r.unmatched.length, 0); // no lines at all; difference comes from stated closing
});

// ---------- no tax / no payment ----------

test('no tax: reconciliation does not calculate tax; tax_withholding=not_calculated; no tax fields', () => {
  const r = reconcile({ account: 'cash', opening: 0, closing: 50, sourceLines: [{ id: 's', amount: 50, tax_withholding: 'not_calculated' }], ledgerLines: [{ id: 's', amount: 50, type: 'charge' }], ...PERIOD });
  assert.equal(r.tax_withholding, 'not_calculated');
  assert.ok(!('tax' in r) && !('tax_amount' in r) && !('withholding' in r) && !('tax_rate' in r));
  // cannot smuggle tax on a line
  const cleaned = JSON.parse(JSON.stringify(r));
  assert.ok(!('tax' in cleaned));
});

test('no payment: reconciliation is NOT payment processing; disbursement=not_processed; no bank transfer', () => {
  const r = reconcile({ account: 'cash', opening: 0, closing: 50, sourceLines: [{ id: 's', amount: 50 }], ledgerLines: [{ id: 's', amount: 50, type: 'charge' }], ...PERIOD });
  assert.equal(r.disbursement, 'not_processed');
  assert.ok(!('disbursement_processed' in r) && !('payment_sent' in r) && !('bank_transfer' in r));
});

// ---------- rounding / money ----------

test('round money 2; no -0; floating error collapsed; no negative except credit/refund on inputs', () => {
  const r = reconcile({
    account: 'cash', opening: 0.1, closing: 0.3, ...PERIOD,
    sourceLines: [{ id: 'a', amount: 0.1, account: 'cash' }, { id: 'b', amount: 0.1, account: 'cash' }],
    ledgerLines: [{ id: 'a', amount: 0.1, type: 'charge', account: 'cash' }, { id: 'b', amount: 0.1, type: 'charge', account: 'cash' }],
  });
  assert.equal(r.source_net, 0.2);
  assert.equal(r.ledger_net, 0.2);
  assert.equal(r.ledger_closing, 0.3);
  assert.equal(r.reconciling, 0);
  assert.equal(r.balanced, true);
  assert.ok(!Object.is(r.reconciling, -0));
});

test('rejects NaN/Infinity/non-finite opening/closing/line amounts (no silent); no negative except credit/refund', () => {
  assert.throws(() => reconcile({ account: 'cash', opening: NaN, closing: 0, sourceLines: [], ledgerLines: [], ...PERIOD }), /finite|invalid|number/i);
  assert.throws(() => reconcile({ account: 'cash', opening: 0, closing: Infinity, sourceLines: [], ledgerLines: [], ...PERIOD }), /finite|invalid|number/i);
  assert.throws(() => reconcile({ account: 'cash', opening: 0, closing: 0, sourceLines: [{ id: 'x', amount: NaN }], ledgerLines: [], ...PERIOD }), /finite|invalid|number/i);
  // a negative amount on a non-credit/refund line is rejected
  assert.throws(() => reconcile({ account: 'cash', opening: 0, closing: 0, sourceLines: [{ id: 'x', amount: -5, type: 'charge' }], ledgerLines: [], ...PERIOD }), /negative/i);
});

// ---------- period + account scoping ----------

test('period filtering: lines outside [period_start,period_end] excluded; inclusive end', () => {
  const r = reconcile({
    account: 'cash', opening: 100, closing: 150, period_start: '2026-12-01', period_end: '2026-12-31',
    sourceLines: [
      { id: 'in', amount: 50, account: 'cash', recorded_at: '2026-12-31' },
      { id: 'out', amount: 999, account: 'cash', recorded_at: '2027-01-15' },
      { id: 'before', amount: 999, account: 'cash', recorded_at: '2026-11-30' },
    ],
    ledgerLines: [{ id: 'in', amount: 50, type: 'charge', account: 'cash', recorded_at: '2026-12-15' }],
  });
  assert.equal(r.source_net, 50, 'out-of-period source excluded');
  assert.equal(r.ledger_net, 50);
  assert.equal(r.balanced, true);
  assert.ok(!r.unmatched.some((u) => u.id === 'out' || u.id === 'before'));
});

test('account scoping: lines for a different account excluded; no cross-account double count', () => {
  const r = reconcile({
    account: 'cash', opening: 100, closing: 150, ...PERIOD,
    sourceLines: [{ id: 's1', amount: 50, account: 'cash' }, { id: 'b1', amount: 999, account: 'bank' }],
    ledgerLines: [{ id: 's1', amount: 50, type: 'charge', account: 'cash' }, { id: 'b1', amount: 999, type: 'charge', account: 'bank' }],
  });
  assert.equal(r.source_net, 50);
  assert.equal(r.ledger_net, 50);
  assert.equal(r.balanced, true);
});

// ---------- matching without ids ----------

test('match by amount+account when no ids; no double count', () => {
  const r = reconcile({
    account: 'cash', opening: 100, closing: 150, ...PERIOD,
    sourceLines: [{ amount: 50, account: 'cash' }],
    ledgerLines: [{ amount: 50, type: 'charge', account: 'cash' }],
  });
  assert.equal(r.matched.length, 1);
  assert.equal(r.balanced, true);
  assert.equal(r.reconciling, 0);
});

// ---------- no secrets ----------

test('no secrets in reconciliation output', () => {
  const r = reconcile({
    account: 'cash', opening: 100, closing: 150, ...PERIOD,
    sourceLines: [{ id: 's1', amount: 50, account: 'cash', api_key: 'SHOULD-NOT-LEAK', password: 'x' }],
    ledgerLines: [{ id: 's1', amount: 50, type: 'charge', account: 'cash', token: 'SHOULD-NOT-LEAK' }],
  });
  const json = JSON.stringify(r);
  assert.ok(!json.includes('SHOULD-NOT-LEAK'), 'no secret values leaked');
  assert.ok(!/password|api[-_]?key|"token"|secret/i.test(json), 'no secret keys leaked');
});

// ---- Fix round 1/5 finding #2: negative credit/refund raw amount matches app/finance + chart-of-accounts (SIGN*raw; no Math.abs) ----
test('negative credit/refund amount matches app/finance signedAmount + totals (SIGN*raw; no abs)', async () => {
  const { studentBalance, totals } = await import('../app/finance.mjs');
  const { signedAmount } = await import('../app/chart-of-accounts.mjs');
  const credit = { student_id: 'a', amount: -5, type: 'credit', account: 'cash' };
  const refund = { student_id: 'a', amount: -5, type: 'refund', account: 'cash' };

  // app/finance + chart agree: credit -, refund + ; SIGN[type]*raw (no Math.abs)
  assert.equal(signedAmount(credit), 5);
  assert.equal(studentBalance('a', [credit]), 5);
  assert.equal(totals([credit]).balance, 5);
  assert.equal(signedAmount(refund), -5);
  assert.equal(studentBalance('a', [refund]), -5);

  const rc = reconcile({ account: 'cash', opening: 100, closing: 105, sourceLines: [], ledgerLines: [{ id: 'c', student_id: 'a', amount: -5, type: 'credit', account: 'cash' }], period_start: '2026-12-01', period_end: '2026-12-31' });
  assert.equal(rc.ledger_net, 5, 'negative credit -> +5 like app/finance; not opposite');
  assert.equal(rc.ledger_net, studentBalance('a', [{ student_id: 'a', amount: -5, type: 'credit', account: 'cash' }]));
  assert.equal(rc.ledger_net, totals([{ amount: -5, type: 'credit' }]).balance);
  assert.equal(rc.ledger_net, signedAmount({ amount: -5, type: 'credit' }));

  const rr = reconcile({ account: 'cash', opening: 100, closing: 95, sourceLines: [], ledgerLines: [{ id: 'r', student_id: 'a', amount: -5, type: 'refund', account: 'cash' }], period_start: '2026-12-01', period_end: '2026-12-31' });
  assert.equal(rr.ledger_net, -5, 'negative refund -> -5 like app/finance; not opposite');
  assert.equal(rr.ledger_net, studentBalance('a', [{ student_id: 'a', amount: -5, type: 'refund', account: 'cash' }]));
  assert.equal(rr.ledger_net, signedAmount({ amount: -5, type: 'refund' }));
});

test('still rejects negative on non-credit/refund types (no negative except credit/refund)', () => {
  assert.throws(() => reconcile({ account: 'cash', opening: 0, closing: 0, sourceLines: [{ id: 'x', amount: -5, type: 'charge' }], ledgerLines: [], period_start: '', period_end: '' }), /negative/i);
  assert.throws(() => reconcile({ account: 'cash', opening: 0, closing: 0, sourceLines: [{ id: 'x', amount: -5, type: 'payment' }], ledgerLines: [], period_start: '', period_end: '' }), /negative/i);
});
