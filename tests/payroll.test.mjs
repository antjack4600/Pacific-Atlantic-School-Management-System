import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePay, payStub, payrollToCsv } from '../app/payroll.mjs';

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
