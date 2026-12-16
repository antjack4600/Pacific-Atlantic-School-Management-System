// Pacific Atlantic School Management System — staff attendance service (website).
//
// Check-in/check-out for one school on top of app/staff-attendance.mjs.
// The school account records for any staff member; a teacher only for
// themselves. Check-out closes the same open record (never overwrites a
// closed one) and reports hours. Students and parents see nothing.
// No pay change, no payment, no tax.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { checkIn, checkOut, hoursWorked } from './staff-attendance.mjs';

const isAdmin = (u) => u?.account_kind === 'school' || u?.role === 'admin';
const isStaff = (u) => isAdmin(u) || u?.role === 'teacher';
const STAFF_ROLES = ['admin', 'teacher'];

const clean = (a) => ({
  attendance_id: a.attendance_id,
  staff_id: a.staff_id,
  check_in_at: a.check_in_at,
  check_out_at: a.check_out_at ?? null,
  hours: hoursWorked(a),
});

function asEnrollmentError(e) {
  const msg = String(e?.message || e);
  if (/^invalid-argument:/.test(msg)) return new EnrollmentError('invalid-argument', msg.replace(/^invalid-argument:\s*/, ''));
  if (/^permission-denied:/.test(msg)) return new EnrollmentError('permission-denied', msg.replace(/^permission-denied:\s*/, ''));
  return e;
}

export async function checkInStaff({ actor, store, staff_id, now = () => new Date() } = {}) {
  if (!actor || !actor.school_id || !actor.user_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (!isStaff(actor)) throw new EnrollmentError('permission-denied', 'staff account required');
  const targetId = staff_id || actor.user_id;
  if (targetId !== actor.user_id && !isAdmin(actor)) throw new EnrollmentError('permission-denied', 'only the school account can check in another staff member');

  return store.runTransaction(async (tx) => {
    const target = await tx.get('users', targetId);
    if (!target) throw new EnrollmentError('not-found', `staff ${targetId} not found`);
    if (target.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'staff is not in your school');
    if (!STAFF_ROLES.includes(target.role) && target.account_kind !== 'school') throw new EnrollmentError('invalid-argument', 'target is not a staff member');
    let record;
    try {
      record = checkIn({ staff_id: targetId, school_id: actor.school_id, role: STAFF_ROLES.includes(target.role) ? target.role : 'admin', recorded_by: actor.user_id, check_in_at: now().toISOString() });
    } catch (e) { throw asEnrollmentError(e); }
    const existing = await tx.get('staff_attendance', record.attendance_id);
    if (existing) return { status: 'duplicate', attendance_id: record.attendance_id };
    await tx.put('staff_attendance', record.attendance_id, record);
    return { status: 'created', attendance_id: record.attendance_id };
  });
}

export async function checkOutStaff({ actor, store, attendance_id, now = () => new Date() } = {}) {
  if (!actor || !actor.school_id || !actor.user_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (!isStaff(actor)) throw new EnrollmentError('permission-denied', 'staff account required');
  if (!attendance_id) throw new EnrollmentError('invalid-argument', 'attendance_id required');

  return store.runTransaction(async (tx) => {
    const row = await tx.get('staff_attendance', attendance_id);
    if (!row) throw new EnrollmentError('not-found', `staff attendance ${attendance_id} not found`);
    if (row.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'record is not in your school');
    if (row.staff_id !== actor.user_id && !isAdmin(actor)) throw new EnrollmentError('permission-denied', 'only the school account can check out another staff member');
    if (row.check_out_at) return { status: 'duplicate', attendance_id, check_out_at: row.check_out_at };
    let closed;
    try {
      closed = checkOut(row, now().toISOString(), { recorded_by: actor.user_id });
    } catch (e) { throw asEnrollmentError(e); }
    await tx.update('staff_attendance', attendance_id, { check_out_at: closed.check_out_at });
    return { status: 'closed', attendance_id, hours: hoursWorked(closed) };
  });
}

export async function listStaffAttendance({ actor, store } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  let rows = (await store.list('staff_attendance')).filter((a) => a.school_id === actor.school_id);
  if (!isAdmin(actor)) rows = isStaff(actor) ? rows.filter((a) => a.staff_id === actor.user_id) : [];
  return rows
    .sort((a, b) => String(b.check_in_at || '').localeCompare(String(a.check_in_at || '')))
    .map(clean);
}
