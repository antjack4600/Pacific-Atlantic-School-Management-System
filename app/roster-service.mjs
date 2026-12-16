// Pacific Atlantic School Management System — roster management service.
//
// Adds/removes students and classes for one school. Only the school account
// may change its roster; class rosters are kept in sync atomically. Ids are
// globally unique and never reused.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { canManageUsers } from './school-accounts.mjs';
import { assignStudentIds } from './school-enrollment-import.mjs';
import { isValidClass } from '../sms/sms-types.mjs';

const slug = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function requireSchoolActor(actor) {
  if (!canManageUsers(actor)) throw new EnrollmentError('permission-denied', 'school account required');
}
function requireOwnSchool(actor, record) {
  if (record.school_id && record.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'record is not in your school');
}

async function uniqueId(tx, collection, base, reserved) {
  let candidate = base || 'item';
  let n = 1;
  while (reserved.has(candidate) || (await tx.get(collection, candidate))) { n += 1; candidate = `${base}-${n}`; }
  reserved.add(candidate);
  return candidate;
}

export async function addStudent({ actor, store, name, class_id = '', grade_level = '', now = () => new Date().toISOString() } = {}) {
  requireSchoolActor(actor);
  const studentName = String(name ?? '').trim();
  if (!studentName) throw new EnrollmentError('invalid-argument', 'student name required');
  return store.runTransaction(async (tx) => {
    let cls = null;
    if (class_id) {
      cls = await tx.get('classes', class_id);
      if (!cls) throw new EnrollmentError('not-found', `class ${class_id} not found`);
      requireOwnSchool(actor, cls);
    }
    const existing = await tx.list('students');
    const [withId] = assignStudentIds([{ name: studentName }], { prefix: 'STU', existing: existing.map((s) => s.student_id) });
    const record = { student_id: withId.student_id, name: studentName, class_id: cls ? class_id : '', grade_level: String(grade_level ?? ''), school_id: actor.school_id, uid: '', created_at: now(), created_by: actor.user_id || '' };
    await tx.put('students', record.student_id, record);
    if (cls) await tx.update('classes', class_id, { student_ids: [...(Array.isArray(cls.student_ids) ? cls.student_ids : []), record.student_id] });
    return { status: 'created', student_id: record.student_id, class_id: record.class_id };
  });
}

export async function removeStudent({ actor, store, student_id } = {}) {
  requireSchoolActor(actor);
  if (!student_id) throw new EnrollmentError('invalid-argument', 'student_id required');
  return store.runTransaction(async (tx) => {
    const student = await tx.get('students', student_id);
    if (!student) throw new EnrollmentError('not-found', `student ${student_id} not found`);
    requireOwnSchool(actor, student);
    if (student.class_id) {
      const cls = await tx.get('classes', student.class_id);
      if (cls) await tx.update('classes', student.class_id, { student_ids: (Array.isArray(cls.student_ids) ? cls.student_ids : []).filter((id) => id !== student_id) });
    }
    await tx.remove('students', student_id);
    return { status: 'removed', student_id };
  });
}

export async function addClass({ actor, store, name, grade_level = '', homeroom_teacher = '', subject_id = 'general', now = () => new Date().toISOString() } = {}) {
  requireSchoolActor(actor);
  const className = String(name ?? '').trim();
  if (!className) throw new EnrollmentError('invalid-argument', 'class name required');
  return store.runTransaction(async (tx) => {
    const reserved = new Set();
    const class_id = await uniqueId(tx, 'classes', slug(className), reserved);
    let teacher_id = '';
    if (homeroom_teacher) {
      const teachers = await tx.list('teachers');
      const match = teachers.find((t) => t.school_id === actor.school_id && String(t.name).toLowerCase() === String(homeroom_teacher).toLowerCase());
      teacher_id = match ? match.teacher_id : '';
    }
    const record = { class_id, name: className, subject_id: String(subject_id || 'general'), teacher_id, grade_level: String(grade_level ?? ''), room: '', school_id: actor.school_id, student_ids: [], created_at: now() };
    await tx.put('classes', class_id, record);
    return { status: 'created', class_id, teacher_id };
  });
}
