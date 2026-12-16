// Pacific Atlantic School Management System — payroll service (website).
//
// Records and lists pay periods for one school on top of the payroll core
// (app/payroll.mjs). Only the school account writes; teachers read their own
// pay rows; students and parents see none. No payment processing, no
// disbursement, no tax: the core's honest flags are kept. Create-only.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { calculatePay } from './payroll.mjs';

const isAdmin = (u) => u?.account_kind === 'school' || u?.role === 'admin';
const isStaff = (u) => isAdmin(u) || u?.role === 'teacher';
const STAFF_ROLES = ['admin', 'teacher'];

const clean = (p) => ({
  payroll_id: p.payroll_id,
  staff_id: p.staff_id,
  staff_name: p.staff_name,
  pay_type: p.pay_type,
  period_label: p.period_label,
  base_amount: p.base_amount,
  hours: p.hours,
  overtime_hours: p.overtime_hours,
  regular_pay: p.regular_pay,
  overtime_pay: p.overtime_pay,
  allowance_total: p.allowance_total,
  deduction_total: p.deduction_total,
  gross_pay: p.gross_pay,
  net_pay: p.net_pay,
  approval_status: p.approval_status,
});

function asEnrollmentError(e) {
  const msg = String(e?.message || e);
  if (/^invalid-argument:/.test(msg)) return new EnrollmentError('invalid-argument', msg.replace(/^invalid-argument:\s*/, ''));
  if (/^permission-denied:/.test(msg)) return new EnrollmentError('permission-denied', msg.replace(/^permission-denied:\s*/, ''));
  return e;
}

export async function recordPayroll({ actor, store, staff_id, pay_type, base_amount, hours, overtime_hours, period_label = '', period_start, period_end, allowances = [], deductions = [] } = {}) {
  if (!actor || !actor.school_id || !actor.user_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (!isAdmin(actor)) throw new EnrollmentError('permission-denied', 'school account required');
  if (!staff_id) throw new EnrollmentError('invalid-argument', 'staff_id required');

  const users = await store.list('users');
  const target = users.find((u) => u.user_id === staff_id);
  if (!target) throw new EnrollmentError('not-found', `staff ${staff_id} not found`);
  if (target.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'staff is not in your school');
  if (!STAFF_ROLES.includes(target.role) && target.account_kind !== 'school') throw new EnrollmentError('invalid-argument', 'target is not a staff member');

  // hours can come from this school's staff attendance when it exists; the core filters + sums it.
  const attendance = (await store.list('staff_attendance')).filter((a) => a.school_id === actor.school_id && a.staff_id === staff_id);

  let payroll;
  try {
    payroll = calculatePay({
      staff_id, staff_name: target.first_name || target.username || '', pay_type, base_amount, hours, overtime_hours,
      allowances, deductions, period_label, period_start, period_end,
      attendance, school_id: actor.school_id, created_by: actor.user_id, approval_status: 'pending',
    });
  } catch (e) { throw asEnrollmentError(e); }

  return store.runTransaction(async (tx) => {
    const existing = await tx.get('payroll', payroll.payroll_id);
    if (existing) throw new EnrollmentError('conflict', 'payroll record already exists');
    await tx.put('payroll', payroll.payroll_id, payroll);
    return clean(payroll);
  });
}

export async function listPayroll({ actor, store } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  let rows = (await store.list('payroll')).filter((p) => p.school_id === actor.school_id);
  if (!isAdmin(actor)) rows = isStaff(actor) ? rows.filter((p) => p.staff_id === actor.user_id) : [];
  return rows
    .sort((a, b) => String(b.payroll_id || '').localeCompare(String(a.payroll_id || '')))
    .map(clean);
}
