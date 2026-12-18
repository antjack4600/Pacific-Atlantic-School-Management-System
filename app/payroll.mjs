// Payroll (local-first, accounting-style). HR/finance calculates pay; staff view own pay + pay stub.
// NOT a real payment processor; NO tax-withholding/jurisdiction/legal guarantees; NO disbursement; NO payment provider; NO secrets.
// Pay = base salary + allowances - deductions (+ overtime). Gross/net computed; flat scalar; spreadsheet-compatible.
// Task 4 (additive; NO payment; NO tax): optional `attendance[]` (staff_attendance; hours from check-in/out when provided),
//   `school_id`, `period_start`, `period_end`, `approval_status`, `created_by`, `linked_attendance_ids`, `approved_by`.
//   hours derived from attendance when attendance provided; `linked_attendance_ids` records which staff_attendance was used.
//   disbursement='not_processed'; tax_withholding='not_calculated' always; `payment` not a payroll output.
//   NO self approval: `approval_status='approved'` requires a DISTINCT `approved_by` (not created_by, not staff_id);
//   server-side role checked by caller (app/roles.mjs can); no client-claimed role. `school_id` slug (Task1).

import { staffHours, filterAttendance, slugId } from './staff-attendance.mjs';
import { safeDocId, checkReferencesSync } from './referential-integrity.mjs';
import { assertPeriodOpen } from './finance-period.mjs';
import { randomHex } from './random-id.mjs';

export const PAY_TYPES = ['salary', 'hourly'];
export const ALLOWANCE_TYPES = ['allowance'];
export const DEDUCTION_TYPES = ['deduction'];

// payroll approval (no self approval; server-side; no payment). 'pending' safe default.
export const PAYROLL_APPROVAL_STATUSES = ['draft', 'pending', 'approved', 'rejected'];
export const DEFAULT_APPROVAL_STATUS = 'pending';
export const DEFAULT_CREATED_BY = 'local-admin'; // server-side; no real-auth claim
export const DISBURSEMENT_NOT_PROCESSED = 'not_processed';
export const TAX_WITHHOLDING_NOT_CALCULATED = 'not_calculated';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Calculate one pay period for one staff member.
 * @param {object} input
 *   staff_id, staff_name?, pay_type('salary'|'hourly'), base_amount, hours?, overtime_hours?, overtime_rate?,
 *   allowances?: [{label, amount}], deductions?: [{label, amount}], period_label?, period_start?, period_end?, paid_at?
 */
export function calculatePay(input = {}, opts = {}) {
  const rawStaffId = String(input.staff_id ?? '').trim();
  if (rawStaffId === '') throw new Error('invalid-argument: staff_id required');
  const staff_id = safeDocId(rawStaffId);
  if (!staff_id) throw new Error('invalid-argument: staff_id required');
  const pay_type = input.pay_type === 'hourly' ? 'hourly' : 'salary';
  const base_amount = num(input.base_amount);
  if (base_amount < 0) throw new Error('invalid-argument: base_amount >= 0');

  // ---- Task 4 additive; NO payment; NO tax; no client role ----
  // honest no-payment / no-tax cannot be overridden
  if (input.disbursement != null && input.disbursement !== DISBURSEMENT_NOT_PROCESSED) throw new Error('invalid-argument: disbursement must be not_processed (no payment processing/disbursement/bank transfer)');
  if (input.tax_withholding != null && input.tax_withholding !== TAX_WITHHOLDING_NOT_CALCULATED) throw new Error('invalid-argument: tax_withholding must be not_calculated (no tax)');

  const school_id = input.school_id == null || String(input.school_id).trim() === '' ? '' : safeDocId(input.school_id); // Task 1 school slug; '' safe default; no cross-school leak; no __proto__
  const period_start = typeof input.period_start === 'string' ? input.period_start : null;
  const period_end = typeof input.period_end === 'string' ? input.period_end : null;
  const created_by = (typeof input.created_by === 'string' && input.created_by.trim()) ? input.created_by.trim() : DEFAULT_CREATED_BY; // server-side; no real-auth claim

  // staff_attendance (Task 4): hours FROM ATTENDANCE when provided. filtered to THIS staff + school + period. no double count.
  const attendance = Array.isArray(input.attendance) ? input.attendance : [];
  let attendanceHours = null; let linkedFromAttendance = []; let usedAttendance = [];
  if (attendance.length > 0) {
    usedAttendance = filterAttendance(attendance, { staff_id, school_id: school_id || undefined, period_start: period_start || undefined, period_end: period_end || undefined });
    attendanceHours = staffHours(usedAttendance); // check-in/out hours; open contributes 0
    linkedFromAttendance = usedAttendance.map((a) => String(a && (a.attendance_id ?? a.id ?? '')).trim()).filter(Boolean);
  }

  let regular = 0; let overtime = 0; let hoursOut = null; let otHoursOut = null;
  if (pay_type === 'hourly') {
    const rate = base_amount;
    const explicitHours = input.hours != null ? num(input.hours) : null;
    // hours from attendance when provided; else explicit input.hours; else 0
    const totalHours = attendanceHours != null ? attendanceHours : (explicitHours != null ? explicitHours : 0);
    const explicitOt = input.overtime_hours != null ? num(input.overtime_hours) : null;
    const threshold = input.overtime_threshold != null ? num(input.overtime_threshold) : null;
    let hours; let otHours;
    if (explicitOt != null) { hours = totalHours; otHours = explicitOt; } // explicit overtime wins
    else if (attendanceHours != null && threshold != null) { // auto overtime from attendance over threshold
      const t = threshold < 0 ? 0 : threshold;
      otHours = round2(Math.max(0, totalHours - t)); hours = round2(totalHours - otHours);
    } else { hours = totalHours; otHours = 0; }
    const otRate = input.overtime_rate != null ? num(input.overtime_rate) : rate * 1.5;
    if (hours < 0 || otHours < 0 || otRate < 0 || totalHours < 0) throw new Error('invalid-argument: hours/rates >= 0');
    regular = hours * rate; overtime = otHours * otRate;
    hoursOut = round2(hours); otHoursOut = round2(otHours);
  } else {
    regular = base_amount; // salary for period
    overtime = 0;
  }

  // linked_attendance_ids: explicit + derived from attendance used; deduped; flat string list; no secrets
  const explicitLinkedRaw = Array.isArray(input.linked_attendance_ids)
    ? input.linked_attendance_ids
    : (typeof input.linked_attendance_ids === 'string' ? input.linked_attendance_ids.split(/[;|,]/) : []);
  const explicitLinked = explicitLinkedRaw.map((x) => safeDocId(String(x ?? '').trim())).filter((x) => x !== '' && x !== '__proto__');
  const linkedFromAttendanceSafe = linkedFromAttendance.map((x) => safeDocId(x)).filter((x) => x !== '' && x !== '__proto__');
  const linked_attendance_ids = [...new Set([...explicitLinked, ...linkedFromAttendanceSafe])];

  // closed period no silent edit; period='' default ok
  const payrollPeriod = String(input.period_label ?? '').trim() || (period_start ?? '') || (period_end ?? '') || '';
  assertPeriodOpen(payrollPeriod, (opts && (opts.closedPeriods ?? opts.closed_periods ?? opts.closed)) || []);

  // ---- approval; NO self approval; server-side; no client role ----
  const approval_status = input.approval_status == null || input.approval_status === '' ? DEFAULT_APPROVAL_STATUS : String(input.approval_status).trim();
  if (!PAYROLL_APPROVAL_STATUSES.includes(approval_status)) throw new Error(`invalid-argument: approval_status must be one of ${PAYROLL_APPROVAL_STATUSES.join('|')}`);
  const approved_by = (typeof input.approved_by === 'string' && input.approved_by.trim()) ? input.approved_by.trim()
    : (typeof input.approver === 'string' && input.approver.trim() ? input.approver.trim() : '');
  assertNotSelfApproval({ approval_status, created_by, approved_by, staff_id });

  const allowances = list(input.allowances);
  const deductions = list(input.deductions);
  const allowance_total = round2(sumMoney(allowances, 'allowance'));
  const deduction_total = round2(sumMoney(deductions, 'deduction'));
  const gross = round2(regular + overtime + allowance_total);
  const net = round2(gross - deduction_total);
  // NO negative except `credit`/`refund` (not in payroll); payroll never negative; no silent floor; net_pay>=0 required
  if (net < 0) throw new Error('invalid-argument: no negative net_pay (deductions cannot exceed gross; no negative except credit/refund)');

  const payroll = {
    payroll_id: safeDocId(input.payroll_id ?? `pay-${Date.now()}-${randomHex(4)}`),
    staff_id, staff_name: typeof input.staff_name === 'string' ? input.staff_name : '',
    pay_type, base_amount: round2(base_amount),
    period_label: typeof input.period_label === 'string' ? input.period_label : '',
    period_start,
    period_end,
    hours: pay_type === 'hourly' ? hoursOut : null,
    overtime_hours: pay_type === 'hourly' ? otHoursOut : null,
    regular_pay: round2(regular), overtime_pay: round2(overtime),
    allowances: allowances.map((a) => ({ label: String(a.label ?? ''), amount: round2(num(a.amount)) })),
    allowance_total,
    deductions: deductions.map((d) => ({ label: String(d.label ?? ''), amount: round2(num(d.amount)) })),
    deduction_total,
    gross_pay: gross, net_pay: net,
    paid_at: typeof input.paid_at === 'string' ? input.paid_at : null,
    // ---- Task 4 additive (no payment; no tax) ----
    school_id, // Task 1 slug; '' safe default; no __proto__
    approval_status, created_by,
    ...(approved_by ? { approved_by } : {}),
    linked_attendance_ids, // -> staff_attendance ids actually used + any explicit
    hours_from_attendance: attendanceHours, // null when no attendance provided; round2; no pay change in attendance
    // honest flags; cannot claim processing/tax; NO disbursement; NO bank transfer; NOT a payment
    disbursement: DISBURSEMENT_NOT_PROCESSED, // no payment provider wired
    tax_withholding: TAX_WITHHOLDING_NOT_CALCULATED, // not a tax/legal calculation
  };

  // no silent unknown; linked_attendance_ids -> staff_attendance when references pre-resolved; no payment
  if (opts && (opts.references || opts.known || opts.requireReferences)) {
    const refs = checkReferencesSync('payroll', payroll, { references: opts.references || opts.known || {}, batch: opts.batch, batchValid: opts.batchValid });
    if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
  }
  return payroll;
}

/**
 * Approve a payroll record. SERVER-SIDE actor; NO self approval.
 * actor.uid must be a distinct non-empty approver (not the payroll's created_by, not its staff_id).
 * Returns a NEW payroll object (approval_status='approved', approved_by, approved_at); no mutation; no payment.
 */
export function approvePayroll(payroll, actor, { now = () => new Date().toISOString() } = {}) {
  const p = (payroll && typeof payroll === 'object') ? payroll : {};
  const uid = actor && typeof actor === 'object' ? String(actor.uid ?? '').trim() : '';
  // server-side; no client-claimed role read here (role checks are app/roles.mjs can; this only blocks self approval)
  assertNotSelfApproval({
    approval_status: 'approved',
    created_by: p.created_by ?? '',
    staff_id: p.staff_id ?? '',
    approved_by: uid,
  });
  return { ...p, approval_status: 'approved', approved_by: uid, approved_at: now(), disbursement: DISBURSEMENT_NOT_PROCESSED, tax_withholding: TAX_WITHHOLDING_NOT_CALCULATED };
}

/** NO self approval. 'approved' requires a DISTINCT non-empty approved_by (not created_by, not staff_id). */
export function assertNotSelfApproval({ approval_status, created_by, approved_by, staff_id } = {}) {
  if (approval_status !== 'approved') return true;
  const approver = String(approved_by ?? '').trim();
  if (!approver) throw new Error('invalid-argument: approval_status=approved requires approved_by (no self approval)');
  if (approver === String(created_by ?? '').trim()) throw new Error('permission-denied: no self approval (approved_by === created_by)');
  if (approver === String(staff_id ?? '').trim()) throw new Error('permission-denied: no self approval (approved_by === staff_id)');
  return true;
}

// A printable pay stub (plain object; CSV-compatible flat fields + line items). Staff see own.
export function payStub(pay) {
  return {
    ...pay,
    stub_lines: [
      { label: 'Regular pay', amount: pay.regular_pay },
      { label: 'Overtime', amount: pay.overtime_pay },
      ...pay.allowances.map((a) => ({ label: `Allowance: ${a.label}`, amount: a.amount })),
      { label: 'Gross pay', amount: pay.gross_pay },
      ...pay.deductions.map((d) => ({ label: `Deduction: ${d.label}`, amount: -d.amount })),
      { label: 'Net pay', amount: pay.net_pay },
    ],
  };
}

// CSV export (spreadsheet-compatible) of payroll rows (flat scalars + allowance/deduction summaries).
export function payrollToCsv(rows) {
  const cols = ['payroll_id', 'staff_id', 'staff_name', 'pay_type', 'period_label', 'base_amount', 'hours', 'overtime_hours', 'regular_pay', 'overtime_pay', 'allowance_total', 'deduction_total', 'gross_pay', 'net_pay', 'paid_at', 'disbursement', 'tax_withholding'];
  const esc = (v) => { const s0 = v == null ? '' : String(v); const s = /^[=+\-@\t\r]/.test(s0) ? "'" + s0 : s0; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [cols.join(',')];
  for (const r of rows || []) out.push(cols.map((c) => esc(r[c])).join(','));
  return out.join('\r\n') + '\r\n';
}

function num(v) { const n = Number(v); if (!Number.isFinite(n)) throw new Error('invalid-argument: amount must be a finite number'); return n; }
function list(v) { return Array.isArray(v) ? v : []; }
function sumMoney(items, kind) {
  // reject negative + non-finite line amounts (no negative except credit/refund; payroll never negative); round handled by caller
  let total = 0;
  for (const x of items) {
    const n = num(x.amount ?? 0);
    if (n < 0) throw new Error(`invalid-argument: no negative ${kind} amounts (no negative except credit/refund; payroll never negative)`);
    total += n;
  }
  return total;
}
