import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
 createFinanceRecord,
 studentBalance,
 totals,
 aging,
 byPeriod,
 byAccountTag,
 assertPeriodOpen,
 createFinanceAudit,
 FINANCE_TYPES,
 ACCOUNT_TAGS,
 round2,
} from '../app/finance.mjs';

import { ACCOUNT_TAGS as TAGS, isValidAccountTag } from '../app/chart-of-accounts.mjs';
import { aging as agingMod, AGING_BUCKETS } from '../app/finance-aging.mjs';
import { assertPeriodOpen as assertPeriodOpenMod, byPeriod as byPeriodMod, isPeriodOpen, PERIOD_STATUSES } from '../app/finance-period.mjs';
import { createFinanceAudit as createFinanceAuditMod } from '../app/finance-audit.mjs';

const DAY = 24 * 60 * 60 * 1000;

// ---------- schema (additive; flat scalar; no negative except credit/refund; round2) ----------

test('round2', () => {
 assert.equal(round2(1.005), 1.01);
 assert.equal(round2(2.675), 2.68);
 assert.equal(round2(10), 10);
 assert.equal(round2(0.1 + 0.2), 0.3);
 assert.equal(round2(69.995), 70);
 assert.equal(round2(40.005), 40.01);
 assert.equal(round2(-1.005), -1.01); // symmetric for credit/refund + overpaid balances
 assert.equal(round2(100.005), 100.01);
 assert.throws(() => round2(NaN), /invalid-argument/);
 assert.throws(() => round2(Infinity), /invalid-argument/);
 assert.throws(() => round2('x'), /invalid-argument/);
});

test('NaN rejected', () => {
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: NaN }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 'not-a-number' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: Infinity }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -Infinity }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: {} }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: [] }), /invalid-argument/);
 // aggregation never emits NaN
 const t = totals([{ student_id: 's1', amount: 5, type: 'charge' }]);
 assert.ok(Number.isFinite(t.charged) && Number.isFinite(t.balance));
});

test('negative rejected', () => {
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -1, type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -1, type: 'payment' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: -0.001, type: 'charge' }), /invalid-argument/);
 // amount must be explicit (not null/empty -> 0)
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: null, type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: '', type: 'charge' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', type: 'charge' }), /invalid-argument/);
});

test('credit/refund', () => {
 assert.ok(FINANCE_TYPES.includes('credit'));
 assert.ok(FINANCE_TYPES.includes('refund'));
 assert.deepEqual([...FINANCE_TYPES].sort(), ['charge', 'credit', 'payment', 'refund']);
 const credit = createFinanceRecord({ student_id: 's1', amount: 10, type: 'credit' });
 const refund = createFinanceRecord({ student_id: 's1', amount: 10, type: 'refund' });
 assert.equal(credit.type, 'credit'); assert.equal(refund.type, 'refund');
 // credit reduces balance owed; refund restores it; round2 applied
 const recs = [
  createFinanceRecord({ student_id: 's1', amount: 100, type: 'charge' }),
  createFinanceRecord({ student_id: 's1', amount: 10, type: 'credit' }),
 ];
 assert.equal(studentBalance('s1', recs), 90); // 100 - 10 = 90
 // invalid type rejected; no silent coercion
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'x' }), /invalid-argument/);
});

test('explicit FINANCE_TYPES; unknown type rejected', () => {
 assert.deepEqual(FINANCE_TYPES, ['charge', 'payment', 'credit', 'refund']);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'bogus' }), /invalid-argument/);
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: '' }), /invalid-argument/); // explicit empty -> reject; no silent default inside explicit ''
});

test('additive optional fields; defaults; flat scalar; no secrets', () => {
 const base = createFinanceRecord({ student_id: 's1', amount: 10, type: 'charge' });
 // keeps existing keys
 for (const k of ['record_id', 'student_id', 'amount', 'type', 'category', 'term', 'note', 'recorded_at']) assert.ok(k in base, k);
 // adds optional keys with safe defaults
 assert.equal(base.school_id, '');
 assert.equal(base.party_type, '');
 assert.equal(base.party_id, '');
 assert.equal(base.invoice_id, '');
 assert.equal(base.vendor_id, '');
 assert.equal(base.staff_id, '');
 assert.equal(base.period, '');
 assert.equal(base.source, '');
 assert.equal(base.created_by, 'local-admin'); // safe default; no real-auth claim
 assert.ok(typeof base.audit_id === 'string' && base.audit_id.length > 0); // audit_id generated
 assert.equal(base.account_tag, '');
 assert.equal(base.currency, 'USD');
 assert.equal(base.linked_attendance_id, '');
 assert.equal(base.disbursement, 'not_processed');
 assert.equal(base.tax_withholding, 'not_calculated');
 // no `class_id` grade shape
 assert.ok(!('class_id' in base));
 // values passed through (flat scalars)
 const r = createFinanceRecord({
  student_id: 's1', amount: 10, type: 'charge',
  school_id: 'Pacific Atlantic', party_type: 'student', party_id: 's1',
  invoice_id: 'inv-1', vendor_id: 'vend-1', staff_id: 't1', period: '2026-12',
  source: 'import', created_by: 'admin', audit_id: 'audit-x', account_tag: 'tuition_revenue',
  currency: 'USD', linked_attendance_id: 'att-1', category: 'tuition', term: 'fall', note: 'n',
 });
 assert.equal(r.school_id, 'pacific-atlantic'); // school_id slug (Task 1)
 assert.equal(r.party_type, 'student'); assert.equal(r.party_id, 's1');
 assert.equal(r.invoice_id, 'inv-1'); assert.equal(r.vendor_id, 'vend-1'); assert.equal(r.staff_id, 't1');
 assert.equal(r.period, '2026-12'); assert.equal(r.source, 'import'); assert.equal(r.created_by, 'admin');
 assert.equal(r.audit_id, 'audit-x'); assert.equal(r.account_tag, 'tuition_revenue'); assert.equal(r.currency, 'USD');
 assert.equal(r.linked_attendance_id, 'att-1');
 // no secrets in output
 const withSecret = createFinanceRecord({ student_id: 's1', amount: 1, type: 'charge', password: 'x', api_key: 'y', token: 'z' });
 assert.ok(!('password' in withSecret) && !('api_key' in withSecret) && !('token' in withSecret));
 const json = JSON.stringify(withSecret);
 assert.ok(!json.includes('"x"') || !json.includes('password'));
 // nested objects not copied to scalar fields
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'charge', note: { evil: true } }), /invalid-argument/);
});

// ---------- account tags ----------

test('account_tag', () => {
 assert.ok(Array.isArray(ACCOUNT_TAGS));
 for (const tag of [
  'cash', 'bank', 'accounts_receivable', 'accounts_payable',
  'tuition_revenue', 'fees_revenue',
  'expense_salary', 'expense_supplies', 'expense_books', 'expense_facilities',
  'deferred_revenue', 'restricted_fund', 'unrestricted_fund',
 ]) assert.ok(ACCOUNT_TAGS.includes(tag), tag);
 assert.deepEqual([...ACCOUNT_TAGS].sort(), [...TAGS].sort());
 assert.ok(isValidAccountTag('cash'));
 assert.ok(!isValidAccountTag('bogus'));
 // applied to record
 const r = createFinanceRecord({ student_id: 's1', amount: 10, type: 'charge', account_tag: 'tuition_revenue' });
 assert.equal(r.account_tag, 'tuition_revenue');
 // invalid tag rejected
 assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, type: 'charge', account_tag: 'bogus' }), /invalid-argument/);
});

test('byAccountTag', () => {
 const recs = [
  createFinanceRecord({ student_id: 's1', amount: 100, type: 'charge', account_tag: 'tuition_revenue' }),
  createFinanceRecord({ student_id: 's1', amount: 40, type: 'payment', account_tag: 'cash' }),
  createFinanceRecord({ student_id: 's2', amount: 10, type: 'charge', account_tag: 'tuition_revenue' }),
 ];
 const byTag = byAccountTag(recs);
 assert.equal(byTag.tuition_revenue.charged, 110);
 assert.equal(byTag.tuition_revenue.balance, 110);
 assert.equal(byTag.cash.paid, 40);
 assert.equal(byTag.cash.balance, -40);
});

// ---------- period ----------

test('period closed rejected', () => {
 assert.ok(PERIOD_STATUSES.includes('open') && PERIOD_STATUSES.includes('closed'));
 // assertPeriodOpen pure
 assert.equal(assertPeriodOpen('2026-12', []), true);
 assert.equal(assertPeriodOpen('2026-12', ['2026-11']), true);
 assert.throws(() => assertPeriodOpen('2026-12', ['2026-12']), /closed/);
 assert.throws(() => assertPeriodOpen('2026-12', [{ period: '2026-12', status: 'closed' }]), /closed/);
 assert.ok(isPeriodOpen('2026-12', ['2026-11']));
 assert.ok(!isPeriodOpen('2026-12', ['2026-12']));
 // createFinanceRecord rejects writing to a closed period (no silent edit)
 assert.throws(
  () => createFinanceRecord({ student_id: 's1', amount: 1, type: 'charge', period: '2026-11' }, { closedPeriods: ['2026-11'] }),
  /closed/,
 );
 // same pure fn exposed from module
 assert.throws(() => assertPeriodOpenMod('2026-12', ['2026-12']), /closed/);
 // period missing -> '' safe default; open
 const p = createFinanceRecord({ student_id: 's1', amount: 1, type: 'charge' });
 assert.equal(p.period, '');
});

test('byPeriod', () => {
 const recs = [
  createFinanceRecord({ student_id: 's1', amount: 100, type: 'charge', period: '2026-11' }),
  createFinanceRecord({ student_id: 's1', amount: 40, type: 'payment', period: '2026-11' }),
  createFinanceRecord({ student_id: 's1', amount: 10, type: 'charge', period: '2026-12' }),
  createFinanceRecord({ student_id: 's1', amount: 1, type: 'charge' }), // period '' missing
 ];
 const byP = byPeriod(recs);
 assert.equal(byP['2026-11'].charged, 100);
 assert.equal(byP['2026-11'].paid, 40);
 assert.equal(byP['2026-11'].balance, 60);
 assert.equal(byP['2026-12'].charged, 10);
 assert.equal(byP[''].charged, 1); // missing period safe
 assert.deepEqual(byPeriodMod(recs), byP);
});

// ---------- aging ----------

test('aging buckets', () => {
 const asOf = new Date('2026-12-03T00:00:00Z');
 const mk = (daysAgo, amount, type = 'charge') => createFinanceRecord({
  student_id: 's1', amount, type, recorded_at: new Date(asOf.getTime() - daysAgo * DAY).toISOString(),
 });
 const recs = [
  mk(0, 10),      // current (today)
  mk(15, 20),     // 1-30
  mk(30, 30),     // 1-30 boundary
  mk(45, 40),     // 31-60
  mk(60, 50),     // 31-60 boundary
  mk(75, 60),     // 61-90
  mk(90, 70),     // 61-90 boundary
  mk(120, 80),    // 90+
 ];
 const a = aging(recs, asOf);
 assert.ok(AGING_BUCKETS.includes('current'));
 for (const b of ['current', '1-30', '31-60', '61-90', '90+']) assert.ok(b in a.buckets, b);
 assert.equal(a.buckets.current, 10);
 assert.equal(a.buckets['1-30'], 50); // 20+30
 assert.equal(a.buckets['31-60'], 90); // 40+50
 assert.equal(a.buckets['61-90'], 130); // 60+70
 assert.equal(a.buckets['90+'], 80);
 assert.equal(a.total, 360); // sum of all charges
 // total == sum of buckets (no double counting)
 const sum = Object.values(a.buckets).reduce((x, y) => x + y, 0);
 assert.equal(round2(sum), a.total);
 // payments reduce balance in their age bucket; round2
 const withPay = aging([...recs, mk(45, 10, 'payment')], asOf);
 assert.equal(withPay.buckets['31-60'], 80); // 90 - 10
 // pure module export + as_of echo
 assert.equal(agingMod(recs, asOf).total, 360);
 assert.ok(typeof a.as_of === 'string');
});

test('aging: pure; no mutation; empty safe', () => {
 assert.deepEqual(aging([], new Date()).buckets, { current: 0, '1-30': 0, '31-60': 0, '61-90': 0, '90+': 0 });
 const recs = [createFinanceRecord({ student_id: 's1', amount: 5, type: 'charge', recorded_at: '2026-12-01T00:00:00Z' })];
 const snapshot = JSON.stringify(recs);
 aging(recs, new Date('2026-12-03T00:00:00Z'));
 assert.equal(JSON.stringify(recs), snapshot);
});

// ---------- audit ----------

test('audit fields', () => {
 const a = createFinanceAudit({
  school_id: 'Pacific Atlantic', entity: 'finance', entity_id: 'fin-1', action: 'create',
  actor: 'local-admin', before: null, after: { amount: 100 }, at: '2026-12-03T00:00:00Z',
 });
 assert.ok(typeof a.audit_id === 'string' && a.audit_id.length > 0);
 assert.equal(a.school_id, 'pacific-atlantic'); // slug; Task 1 school_id
 assert.equal(a.entity, 'finance');
 assert.equal(a.entity_id, 'fin-1');
 assert.equal(a.action, 'create');
 assert.equal(a.actor, 'local-admin'); // server-side; no real-auth claim
 assert.equal(Date.parse(a.at), Date.parse('2026-12-03T00:00:00Z'));
 assert.equal(a.before, null);
 assert.deepEqual(a.after, { amount: 100 });
 // defaults when missing
 const d = createFinanceAudit({ entity_id: 'fin-1' });
 assert.ok(d.audit_id); assert.equal(d.school_id, ''); assert.equal(d.actor, 'local-admin');
 assert.ok(!Number.isNaN(Date.parse(d.at))); // generated ISO timestamp
 assert.ok(!('before' in d) || d.before == null); assert.ok(!('after' in d) || d.after == null);
 // action default
 assert.equal(d.action, 'create');
 // no secrets leaked in before/after
 const s = createFinanceAudit({ entity_id: 'x', after: { amount: 1, api_key: 'SECRET', token: 't' } });
 assert.ok(!JSON.stringify(s).includes('SECRET'));
 // no `class_id`
 assert.ok(!('class_id' in a));
 // pure module export
 assert.ok(createFinanceAuditMod({ entity_id: 'x' }).audit_id);
 // no payment/tax fields
 assert.equal(a.disbursement, 'not_processed');
 assert.equal(a.tax_withholding, 'not_calculated');
});

// ---------- re-exports / modules ----------

test('modules + re-exports; additive; nothing removed', () => {
 assert.equal(agingMod, aging);
 assert.equal(assertPeriodOpenMod, assertPeriodOpen);
 assert.equal(byPeriodMod, byPeriod);
 assert.equal(createFinanceAuditMod, createFinanceAudit);
 assert.equal(TAGS, ACCOUNT_TAGS);
 // existing pure fns still work
 assert.equal(typeof studentBalance, 'function');
 assert.equal(typeof totals, 'function');
});
