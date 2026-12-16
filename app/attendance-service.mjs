// Pacific Atlantic School Management System — attendance service.
//
// Marks and lists attendance for one school. Staff (school account or teacher)
// mark students who are on the class roster; marks are create-only per
// student/class/day (a repeat is a duplicate or a conflict, never an
// overwrite). Students and parents read only their own attendance.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { ATTENDANCE_STATUSES } from '../sms/sms-types.mjs';

const STAFF_ROLES = ['admin', 'teacher'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const slug = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export async function recordAttendance({ actor, store, class_id, student_id, status, date, now = () => new Date() } = {}) {
  if (!actor || !actor.school_id || !STAFF_ROLES.includes(actor.role)) throw new EnrollmentError('permission-denied', 'staff account required');
  if (!class_id) throw new EnrollmentError('invalid-argument', 'class_id required');
  if (!student_id) throw new EnrollmentError('invalid-argument', 'student_id required');
  if (!ATTENDANCE_STATUSES.includes(status)) throw new EnrollmentError('invalid-argument', `status must be ${ATTENDANCE_STATUSES.join('|')}`);
  const day = date || now().toISOString().slice(0, 10);
  if (!DATE_RE.test(day)) throw new EnrollmentError('invalid-argument', 'date must be YYYY-MM-DD');
  const attendance_id = `att-${slug(class_id)}-${slug(student_id)}-${day}`;

  return store.runTransaction(async (tx) => {
    const cls = await tx.get('classes', class_id);
    if (!cls) throw new EnrollmentError('not-found', `class ${class_id} not found`);
    if (cls.school_id && cls.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'class is not in your school');
    if (!Array.isArray(cls.student_ids) || !cls.student_ids.includes(student_id)) throw new EnrollmentError('invalid-argument', 'student is not on this class roster');

    const existing = await tx.get('attendance', attendance_id);
    if (existing) {
      return existing.status === status
        ? { status: 'duplicate', attendance_id, existing_status: existing.status }
        : { status: 'conflict', attendance_id, existing_status: existing.status, requested_status: status };
    }

    const record = {
      attendance_id,
      student_id,
      class_id,
      status,
      date: day,
      teacher_id: actor.teacher_id || actor.user_id || actor.uid || '',
      recorded_by: actor.user_id || actor.uid || '',
      taken_at: `${day}T00:00:00.000Z`,
    };
    await tx.put('attendance', attendance_id, record);
    return { status: 'created', attendance_id };
  });
}

export async function listAttendance({ actor, store, class_id = '', student_id = '', date = '' } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  const classes = (await store.list('classes')).filter((c) => c.school_id === actor.school_id);
  const classIds = new Set(classes.map((c) => c.class_id));
  let rows = (await store.list('attendance')).filter((a) => classIds.has(a.class_id));
  if (actor.role === 'student' || actor.role === 'parent') rows = rows.filter((a) => actor.student_id && a.student_id === actor.student_id);
  if (class_id) rows = rows.filter((a) => a.class_id === class_id);
  if (student_id) rows = rows.filter((a) => a.student_id === student_id);
  if (date) rows = rows.filter((a) => a.date === date);
  return rows.map((a) => ({ attendance_id: a.attendance_id, student_id: a.student_id, class_id: a.class_id, status: a.status, date: a.date, taken_at: a.taken_at }));
}
