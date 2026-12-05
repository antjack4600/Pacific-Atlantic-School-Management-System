import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePay, payStub, payrollToCsv, approvePayroll } from '../app/payroll.mjs';

test('salary: regular + allowances - deductions = gross/net; honest no-disbursement/no-tax', () => {
  const p = calculatePay({ staff_id: 't1', staff_name: 'T One', pay_type: 'salary', base_amount: 5000, period_label: '2026-11', allowances: [{ label: 'transport', amount: 100 }], deductions: [{ label: 'insurance', amount: 50 }] });
  assert.equal(p.regular_pay, 5000); assert.equal(p.overtime_pay, 0);
  assert.equal(p.allowance_total, 100); assert.equal(p.deduction_total, 50);
  assert.equal(p.gross_pay, 5100); assert.equal(p.net_pay, 5050);
  assert.equal(p.disbursement, 'not_processed'); assert.equal(p.tax_withholding, 'not_calculated');
});

test('hourly: regular + overtime (default 1.5x) + allowances - deductions', () => {
  const p = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, hours: 40, overtime_hours: 5, allowances: [{ label: 'meal', amount: 25 }], deductions: [{ label: 'union', amount: 10 }] });
  assert.equal(p.regular_pay, 800); assert.equal(p.overtime_pay, 150); // 5 * 30
  assert.equal(p.gross_pay, 975); assert.equal(p.net_pay, 965);
});

test('hourly custom overtime_rate', () => {
  const p = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, hours: 10, overtime_hours: 2, overtime_rate: 25 });
  assert.equal(p.overtime_pay, 50);
});

test('validation', () => {
  assert.throws(() => calculatePay({ pay_type: 'salary', base_amount: 1 }), /staff_id/);
  assert.throws(() => calculatePay({ staff_id: 't', base_amount: -1 }), /base_amount/);
  assert.throws(() => calculatePay({ staff_id: 't', pay_type: 'hourly', base_amount: 1, hours: -1 }), /hours/);
  assert.throws(() => calculatePay({ staff_id: 't', base_amount: 'x' }), /finite number/);
});

test('payStub: printable lines incl OVERALL net; staff can see own', () => {
  const s = payStub(calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, deductions: [{ label: 'tax', amount: 10 }] }));
  assert.ok(s.stub_lines.some((l) => l.label === 'Gross pay' && l.amount === 100));
  assert.ok(s.stub_lines.some((l) => l.label === 'Net pay' && l.amount === 90));
  assert.ok(s.stub_lines.some((l) => l.label === 'Deduction: tax' && l.amount === -10));
});

test('payrollToCsv spreadsheet-compatible', () => {
  const csv = payrollToCsv([calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100 })]);
  assert.ok(csv.includes('gross_pay')); assert.ok(csv.includes('net_pay')); assert.ok(csv.includes('not_processed'));
});

// ===================== Task 4: payroll-from-attendance + no payment + no self approval =====================
import { createExpense, createVendor } from '../app/finance.mjs';

// staff_attendance rows (Task 4 app/staff-attendance.mjs shape); no pay change in attendance
const ATT = [
  { attendance_id: 'a1', staff_id: 't1', check_in_at: '2026-12-01T09:00:00Z', check_out_at: '2026-12-01T17:00:00Z' }, // 8h
  { attendance_id: 'a2', staff_id: 't1', check_in_at: '2026-12-02T09:00:00Z', check_out_at: '2026-12-02T13:00:00Z' }, // 4h
  { attendance_id: 'a3', staff_id: 't2', check_in_at: '2026-12-02T09:00:00Z', check_out_at: '2026-12-02T17:00:00Z' }, // other staff 8h
];

test('hours from attendance when provided', () => {
  // attendance[] provided -> hours derived from check-in/out, filtered to THIS staff; explicit hours ignored
  const p = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, hours: 999, attendance: ATT });
  assert.equal(p.hours, 12); // 8 + 4, not other-staff a3
  assert.equal(p.regular_pay, 240); // 12 * 20
  assert.equal(p.overtime_pay, 0);
  // period filtering of attendance by period_start/period_end
  const q = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, attendance: ATT, period_start: '2026-12-02', period_end: '2026-12-02T23:59:59Z' });
  assert.equal(q.hours, 4); assert.equal(q.regular_pay, 80);
  // additive school_id + period + created_by + approval_status
  const r = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, attendance: ATT, school_id: 'Pacific Atlantic', period_start: '2026-12-01', period_end: '2026-12-31', created_by: 'admin1' });
  assert.equal(r.school_id, 'pacific-atlantic'); assert.equal(r.period_start, '2026-12-01'); assert.equal(r.period_end, '2026-12-31');
  assert.equal(r.created_by, 'admin1'); assert.equal(r.approval_status, 'pending'); // no self approval; safe default
});

test('overtime', () => {
  // existing explicit overtime preserved (1.5x default; custom rate)
  const a = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, hours: 40, overtime_hours: 5 });
  assert.equal(a.regular_pay, 800); assert.equal(a.overtime_pay, 150); assert.equal(a.gross_pay, 950);
  const b = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, hours: 10, overtime_hours: 2, overtime_rate: 25 });
  assert.equal(b.overtime_pay, 50);
  // overtime from attendance-derived hours via overtime_threshold; explicit overtime_hours wins
  const big = [
    { attendance_id: 'x1', staff_id: 't1', check_in_at: '2026-12-01T09:00:00Z', check_out_at: '2026-12-01T17:00:00Z' }, // 8
    { attendance_id: 'x2', staff_id: 't1', check_in_at: '2026-12-02T09:00:00Z', check_out_at: '2026-12-02T17:00:00Z' }, // 8
    { attendance_id: 'x3', staff_id: 't1', check_in_at: '2026-12-03T09:00:00Z', check_out_at: '2026-12-03T17:00:00Z' }, // 8
    { attendance_id: 'x4', staff_id: 't1', check_in_at: '2026-12-04T09:00:00Z', check_out_at: '2026-12-04T17:00:00Z' }, // 8
    { attendance_id: 'x5', staff_id: 't1', check_in_at: '2026-12-05T09:00:00Z', check_out_at: '2026-12-05T22:00:00Z' }, // 13 -> 45 total
  ];
  const ot = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, attendance: big, overtime_threshold: 40 });
  assert.equal(ot.hours, 40); assert.equal(ot.overtime_hours, 5); assert.equal(ot.overtime_pay, 150); assert.equal(ot.regular_pay, 800); assert.equal(ot.gross_pay, 950);
  // salary never accrues overtime
  const s = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 5000, attendance: big });
  assert.equal(s.overtime_pay, 0); assert.equal(s.regular_pay, 5000);
});

test('linked_attendance_ids', () => {
  const p = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, attendance: ATT });
  assert.deepEqual(p.linked_attendance_ids, ['a1', 'a2']); // ids of attendance actually used; no other-staff; no double count
  // explicit linked_attendance_ids preserved + merged with derived; deduped; no secrets
  const q = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, attendance: ATT, linked_attendance_ids: ['a1', 'zz', 'zz'] });
  assert.deepEqual(q.linked_attendance_ids.sort(), ['a1', 'a2', 'zz']);
  // salary also links attendance when provided
  const s = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 1000, attendance: ATT });
  assert.deepEqual(s.linked_attendance_ids, ['a1', 'a2']);
  // empty when no attendance
  const n = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, hours: 5 });
  assert.deepEqual(n.linked_attendance_ids, []);
  // referential shape: plain string ids; flat scalar list
  for (const id of p.linked_attendance_ids) assert.equal(typeof id, 'string');
});

test('no payment', () => {
  const p = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, attendance: ATT });
  // record is a payroll record, NOT a payment; no payment processing/disbursement/bank transfer; no tax
  assert.ok(!('payment' in p)); assert.ok(!('paid_out' in p)); assert.ok(!('bank_transfer' in p));
  assert.equal(p.disbursement, 'not_processed'); assert.equal(p.tax_withholding, 'not_calculated');
  // cannot claim processing/tax
  assert.throws(() => calculatePay({ staff_id: 't1', base_amount: 1, disbursement: 'processed' }), /disbursement/);
  assert.throws(() => calculatePay({ staff_id: 't1', base_amount: 1, disbursement: 'bank_transfer' }), /disbursement/);
  assert.throws(() => calculatePay({ staff_id: 't1', base_amount: 1, tax_withholding: 'calculated' }), /tax_withholding/);
  // expense + vendor: no payment processing
  const e = createExpense({ amount: 10, vendor_id: 'v1' });
  assert.equal(e.disbursement, 'not_processed'); assert.equal(e.tax_withholding, 'not_calculated'); assert.ok(!('payment' in e));
  assert.throws(() => createExpense({ amount: 10, disbursement: 'processed' }), /disbursement/);
  const v = createVendor({ name: 'Acme' });
  assert.ok(!('payment' in v)); assert.ok(!('disbursement' in v));
});

test('disbursement=not_processed', () => {
  const p = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100 });
  assert.equal(p.disbursement, 'not_processed');
  assert.equal(createExpense({ amount: 5 }).disbursement, 'not_processed');
  assert.doesNotThrow(() => calculatePay({ staff_id: 't1', base_amount: 1, disbursement: 'not_processed' })); // explicit canonical ok
});

test('tax_withholding=not_calculated', () => {
  const p = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100 });
  assert.equal(p.tax_withholding, 'not_calculated');
  assert.equal(createExpense({ amount: 5 }).tax_withholding, 'not_calculated');
  assert.throws(() => calculatePay({ staff_id: 't1', base_amount: 1, tax_withholding: 'withheld' }), /tax_withholding/);
});

test('no self approval', () => {
  // default approval_status pending; created_by safe default; server-side, no client role trust
  const p0 = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100 });
  assert.equal(p0.approval_status, 'pending'); assert.equal(p0.created_by, 'local-admin');
  // invalid approval_status rejected
  assert.throws(() => calculatePay({ staff_id: 't1', base_amount: 1, approval_status: 'approved!' }), /approval_status/);
  assert.throws(() => calculatePay({ staff_id: 't1', base_amount: 1, approval_status: 'self-approved' }), /approval_status/);
  // 'approved' requires a DISTINCT approver; cannot self-approve
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, approval_status: 'approved', created_by: 'admin1' }), /approved_by|self approval/i);
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, approval_status: 'approved', created_by: 'admin1', approved_by: 'admin1' }), /self approval/i); // approver == creator
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, approval_status: 'approved', created_by: 'x', approved_by: 't1' }), /self approval/i); // approver == staff (self)
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, approval_status: 'approved', created_by: 'local-admin', approved_by: 'local-admin' }), /self approval/i);
  // distinct approver allowed
  const ok = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, approval_status: 'approved', created_by: 'admin1', approved_by: 'admin2' });
  assert.equal(ok.approval_status, 'approved'); assert.equal(ok.created_by, 'admin1'); assert.equal(ok.approved_by, 'admin2');
  // expense approval also no self approval
  assert.throws(() => createExpense({ amount: 5, approval_status: 'approved', created_by: 'a', approved_by: 'a' }), /self approval/i);
  assert.throws(() => createExpense({ amount: 5, approval_status: 'approved', created_by: 'a' }), /approved_by|self approval/i);
  // no client role trust: a `role` field in input is ignored for authorization
  const r = calculatePay({ staff_id: 't1', base_amount: 1, role: 'admin', approval_status: 'pending' });
  assert.equal(r.approval_status, 'pending');
});

// ---- createExpense / createVendor (approach A additive; NO payment; no tax; no negative; round2; no secrets) ----
test('createExpense: flat scalar; round2; no negative; account_tag; vendor; period; audit; no payment', () => {
  const e = createExpense({ amount: 19.999, category: 'supplies', account_tag: 'expense_supplies', vendor_id: 'Acme Supplies', school_id: 'Pacific Atlantic', period: '2026-12', source: 'manual', created_by: 'admin', note: 'books', incurred_at: '2026-12-01T00:00:00Z' });
  assert.equal(e.amount, 20); assert.equal(e.account_tag, 'expense_supplies'); assert.equal(e.vendor_id, 'acme-supplies'); // safeDocId; no raw separators
  assert.equal(e.school_id, 'pacific-atlantic'); assert.equal(e.period, '2026-12'); assert.equal(e.created_by, 'admin'); assert.ok(e.expense_id); assert.ok(e.audit_id);
  assert.equal(e.disbursement, 'not_processed'); assert.equal(e.tax_withholding, 'not_calculated'); assert.ok(!('payment' in e));
  // safe defaults
  const d = createExpense({ amount: 5 });
  assert.equal(d.school_id, ''); assert.equal(d.period, ''); assert.equal(d.created_by, 'local-admin'); assert.equal(d.currency, 'USD'); assert.equal(d.vendor_id, '');
  // validation
  assert.throws(() => createExpense({}), /amount/); // amount required
  assert.throws(() => createExpense({ amount: -1 }), /negative|amount/); // no negative
  assert.throws(() => createExpense({ amount: NaN }), /amount/); // NaN rejected
  assert.throws(() => createExpense({ amount: Infinity }), /amount/); // Infinity rejected
  assert.throws(() => createExpense({ amount: 'x' }), /amount/);
  assert.throws(() => createExpense({ amount: 1, account_tag: 'nope' }), /account_tag/);
  assert.throws(() => createExpense({ amount: 1, password: 'x' }), /secret/i); // no secrets
  assert.throws(() => createExpense({ amount: 1, nope: 1 }), /unknown field/i);
  assert.throws(() => createExpense({ amount: 1, disbursement: 'paid' }), /disbursement/);
  assert.throws(() => createExpense({ amount: 1, tax_withholding: 'x' }), /tax_withholding/);
  assert.ok(!('class_id' in e)); // no class_id grade
});

test('createVendor: flat scalar; slug; no payment; no secrets; unknown rejected', () => {
  const v = createVendor({ name: 'Acme Supplies Co.', school_id: 'Pacific Atlantic', email: 'ap@acme.example', contact: 'Sam', address: '1 Main', note: 'preferred' });
  assert.equal(v.vendor_id, 'acme-supplies-co'); assert.equal(v.name, 'Acme Supplies Co.'); assert.equal(v.school_id, 'pacific-atlantic');
  assert.equal(v.email, 'ap@acme.example'); assert.ok(v.created_at); assert.ok(!('payment' in v)); assert.ok(!('disbursement' in v));
  const d = createVendor({ name: 'X' }); assert.equal(d.school_id, ''); assert.equal(d.vendor_id, 'x');
  assert.throws(() => createVendor({}), /name/); // name required
  assert.throws(() => createVendor({ name: 'X', password: 'y' }), /secret/i);
  assert.throws(() => createVendor({ name: 'X', nope: 1 }), /unknown field/i);
  assert.throws(() => createVendor({ name: 'X', contact: { a: 1 } }), /flat scalar/i); // no nested cells
});

// Task4 consumes Task3 finance audit + account_tag + period + no payment
test('createExpense uses Task3 account_tag + audit + period + no payment', () => {
  const e = createExpense({ amount: 12.345, account_tag: 'expense_salary', period: '2026-12', school_id: 's1', created_by: 'admin', vendor_id: 'v' });
  assert.equal(e.amount, 12.35); // round2
  assert.equal(e.account_tag, 'expense_salary'); // Task3 ACCOUNT_TAGS
  assert.equal(e.period, '2026-12');
  assert.equal(e.disbursement, 'not_processed'); assert.equal(e.tax_withholding, 'not_calculated');
  assert.ok(e.audit_id);
  assert.ok(e.audit && typeof e.audit === 'object'); // Task3 createFinanceAudit
  assert.equal(e.audit.entity, 'expense'); assert.equal(e.audit.action, 'create'); assert.equal(e.audit.actor, 'admin');
  assert.equal(e.audit.audit_id, e.audit_id); assert.equal(e.audit.school_id, 's1'); assert.equal(e.audit.disbursement, 'not_processed'); assert.equal(e.audit.tax_withholding, 'not_calculated');
});

test('approvePayroll: server-side; no self approval; no payment', () => {
  const base = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, created_by: 'admin1' });
  // distinct server-side approver
  const ok = approvePayroll(base, { uid: 'admin2', role: 'admin' }, { now: () => '2026-12-04T00:00:00.000Z' });
  assert.equal(ok.approval_status, 'approved'); assert.equal(ok.approved_by, 'admin2'); assert.equal(ok.approved_at, '2026-12-04T00:00:00.000Z');
  assert.equal(ok.disbursement, 'not_processed'); assert.equal(ok.tax_withholding, 'not_calculated'); assert.equal(base.approval_status, 'pending'); // no mutation
  // no self approval: approver == created_by OR approver == staff_id OR empty
  assert.throws(() => approvePayroll(base, { uid: 'admin1' }), /self approval/i);
  assert.throws(() => approvePayroll(base, { uid: 't1' }), /self approval/i);
  assert.throws(() => approvePayroll(base, { uid: '' }), /approved_by|self approval/i);
  assert.throws(() => approvePayroll(base, null), /approved_by|self approval/i);
});

// ===================== Fix round 1 =====================
test('no double count: duplicate attendance rows counted once (hours + linked_attendance_ids)', () => {
  const rec = { attendance_id: 'a1', staff_id: 't1', check_in_at: '2026-12-01T09:00:00Z', check_out_at: '2026-12-01T17:00:00Z' }; // 8h
  const p = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, attendance: [rec, { ...rec }, rec] });
  assert.equal(p.hours, 8); assert.equal(p.hours_from_attendance, 8); // NOT 16/24
  assert.equal(p.regular_pay, 160); assert.equal(p.gross_pay, 160);
  assert.deepEqual(p.linked_attendance_ids, ['a1']); // deduped, no double count
  // `id` fallback key deduped against attendance_id; two distinct ids counted once each
  const q = calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 20, attendance: [rec, { id: 'a1', staff_id: 't1', check_in_at: rec.check_in_at, check_out_at: rec.check_out_at }] });
  assert.equal(q.hours, 8); assert.deepEqual(q.linked_attendance_ids, ['a1']);
});

test('no negative except credit/refund: payroll never negative; reject negative allowances/deductions; no silent floor', () => {
  // base fields already non-negative
  assert.throws(() => calculatePay({ staff_id: 't1', base_amount: -1 }), /base_amount/);
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 1, hours: -1 }), /hours/);
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 1, hours: 1, overtime_hours: -1 }), /hours|overtime/);
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'hourly', base_amount: 1, hours: 1, overtime_rate: -1 }), /rate/);
  // negative allowance rejected
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, allowances: [{ label: 'x', amount: -10 }] }), /negative|allowance|amount/);
  // negative deduction rejected
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, deductions: [{ label: 'x', amount: -10 }] }), /negative|deduction|amount/);
  // NaN/Infinity allowance/deduction rejected
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, allowances: [{ label: 'x', amount: NaN }] }), /finite|amount/);
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, deductions: [{ label: 'x', amount: Infinity }] }), /finite|amount/);
  // deductions cannot exceed gross; no silent floor hiding negative net_pay
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, deductions: [{ label: 'x', amount: 150 }] }), /negative|net_pay|deduction/);
  // net_pay non-negative; deduction_total non-negative; allowance_total non-negative
  const ok = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, allowances: [{ label: 'a', amount: 5 }], deductions: [{ label: 'd', amount: 10 }] });
  assert.ok(ok.net_pay >= 0); assert.ok(ok.deduction_total >= 0); assert.ok(ok.allowance_total >= 0); assert.ok(ok.gross_pay >= 0);
  assert.equal(ok.net_pay, 95); // 100+5-10
  // equality to zero allowed (net_pay==0)
  const z = calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 100, deductions: [{ label: 'd', amount: 100 }] });
  assert.equal(z.net_pay, 0);
  // payroll has no `credit`/`refund` type; `type` is not a payroll field; never negative; no payment; no tax
  const c = calculatePay({ staff_id: 't1', base_amount: 1, type: 'credit' });
  assert.ok(c.net_pay >= 0); assert.equal(c.disbursement, 'not_processed'); assert.equal(c.tax_withholding, 'not_calculated');
});
