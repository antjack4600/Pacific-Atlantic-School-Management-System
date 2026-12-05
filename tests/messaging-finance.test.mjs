import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMessage, messagesFor, inboxFor } from '../app/messaging.mjs';
import { createFinanceRecord, studentBalance, totals, FINANCE_TYPES } from '../app/finance.mjs';

test('createMessage validates from/to/body; kind teacher/parent; no external send', () => {
 assert.throws(() => createMessage({ to: 'x', body: 'hi' }), /invalid-argument/);
 assert.throws(() => createMessage({ from: 'a', to: 'b', body: '' }), /invalid-argument/);
 const m = createMessage({ from: 't1', to: 'p1', body: 'Hi', kind: 'teacher', created_at: '2026-11-29T00:00:00Z' });
 assert.equal(m.kind, 'teacher'); assert.equal(m.from, 't1'); assert.equal(m.to, 'p1'); assert.equal(m.read, false);
});

test('messagesFor = participant (from/to) newest first; inboxFor = recipient', () => {
 const ms = [
 createMessage({ from: 't1', to: 'p1', body: 'a', created_at: '2026-11-20T00:00:00Z' }),
 createMessage({ from: 'p1', to: 't1', body: 'b', created_at: '2026-11-25T00:00:00Z' }),
 createMessage({ from: 't1', to: 't2', body: 'c', created_at: '2026-11-26T00:00:00Z' }),
 ];
 assert.deepEqual(messagesFor('t1', ms).map((m) => m.body), ['c', 'b', 'a']);
 assert.deepEqual(inboxFor('t1', ms).map((m) => m.body), ['b']);
 assert.ok(!messagesFor('t1', ms).some((m) => m.from === 'pX' || m.to === 'pX'));
});

test('finance: createMessage validates; type charge/payment; amount>=0 finite', () => {
 assert.throws(() => createFinanceRecord({ amount: 5 }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 'x' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -1 }), /invalid-argument/);
 const c = createFinanceRecord({ student_id: 's1', amount: 100, type: 'charge', category: 'tuition' });
 const p = createFinanceRecord({ student_id: 's1', amount: 40, type: 'payment' });
 assert.equal(c.type, 'charge'); assert.equal(p.type, 'payment'); assert.equal(c.amount, 100);
});

test('studentBalance + totals: charge adds, payment subtracts; rounded', () => {
 const recs = [
 createFinanceRecord({ student_id: 's1', amount: 100, type: 'charge' }),
 createFinanceRecord({ student_id: 's1', amount: 40.005, type: 'payment' }),
 createFinanceRecord({ student_id: 's1', amount: 10, type: 'charge' }),
 createFinanceRecord({ student_id: 's2', amount: 50, type: 'charge' }),
 ];
 assert.equal(studentBalance('s1', recs), 70); // 100 - 40.005 + 10 = 69.995 -> 70 (round)
 assert.equal(studentBalance('s2', recs), 50);
 const t = totals(recs);
 assert.equal(t.charged, 160); assert.equal(t.paid, 40.01); assert.equal(t.balance, 119.99);
});

// ---- Task 3: Approach A finance schema hardening (additive; no payment; no tax; round2; no negative except credit/refund) ----

test('round2', () => {
 // re-import to keep additive; round2 exported
 const f = createFinanceRecord({ student_id: 's1', amount: 1.005, type: 'charge' });
 assert.equal(f.amount, 1.005); // raw stored; rounding applied on output
 const recs = [
  createFinanceRecord({ student_id: 's1', amount: 0.1, type: 'charge' }),
  createFinanceRecord({ student_id: 's1', amount: 0.2, type: 'charge' }),
 ];
 assert.equal(studentBalance('s1', recs), 0.3); // 0.1+0.2=0.30000000000000004 -> round2 0.3
 assert.equal(totals(recs).charged, 0.3);
});

test('NaN rejected', () => {
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: NaN, type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 'x', type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: Infinity, type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -Infinity, type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: null, type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', type: 'charge' }), /invalid-argument/); // amount required
});

test('negative rejected', () => {
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -1, type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -0.01, type: 'payment' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -5 }), /invalid-argument/); // default type charge
});

test('credit/refund', () => {
 assert.deepEqual(FINANCE_TYPES, ['charge', 'payment', 'credit', 'refund']);
 const credit = createFinanceRecord({ student_id: 's1', amount: 10, type: 'credit' });
 const refund = createFinanceRecord({ student_id: 's1', amount: 5, type: 'refund' });
 assert.equal(credit.type, 'credit'); assert.equal(refund.type, 'refund');
 assert.equal(credit.amount, 10); assert.equal(refund.amount, 5);
 // unknown type rejected (explicit; no silent coercion to charge)
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'bogus' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'negative' }), /invalid-argument/);
 // semantics: charge +, payment -, credit -, refund + ; balance reduced by credit, restored by refund
 const recs = [
  createFinanceRecord({ student_id: 's1', amount: 100, type: 'charge' }),
  createFinanceRecord({ student_id: 's1', amount: 90, type: 'payment' }),
  createFinanceRecord({ student_id: 's1', amount: 10, type: 'credit' }), // 100-90-10 = 0
  createFinanceRecord({ student_id: 's1', amount: 5, type: 'refund' }),  // +5 => 5
  createFinanceRecord({ student_id: 's1', amount: 5, type: 'payment' }), // -5 => 0
 ];
 assert.equal(studentBalance('s1', recs), 0);
});

test('no payment processing flag', () => {
 const c = createFinanceRecord({ student_id: 's1', amount: 100, type: 'payment' });
 assert.equal(c.disbursement, 'not_processed'); // payment record != payment processing
 assert.equal(c.tax_withholding, 'not_calculated'); // no tax
 // cannot claim processing/tax
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'payment', disbursement: 'processed' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'payment', disbursement: 'bank_transfer' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'payment', tax_withholding: 'calculated' }), /invalid-argument/);
 // explicitly passing the honest defaults is fine
 const ok = createFinanceRecord({ student_id: 's1', amount: 1, type: 'payment', disbursement: 'not_processed', tax_withholding: 'not_calculated' });
 assert.equal(ok.disbursement, 'not_processed'); assert.equal(ok.tax_withholding, 'not_calculated');
});
