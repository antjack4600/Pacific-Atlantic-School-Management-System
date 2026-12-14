// Pacific Atlantic School Management System — messaging service.
//
// School-scoped messaging for the website (parity with the desktop Messages
// tab). `from` is always the signed-in actor, recipients must be members of
// the same school, and a message is create-only (never overwritten).
// 'teacher' = staff<->staff, 'parent' = school<->parent. Students read
// messages addressed to them but do not send. No external send: messages are
// stored in PASMS only.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { createMessage, MESSAGE_KINDS } from './messaging.mjs';

const STAFF_ROLES = ['admin', 'teacher'];
const isStaff = (u) => u?.account_kind === 'school' || STAFF_ROLES.includes(u?.role);
const isParent = (u) => u?.role === 'parent';
const isStudent = (u) => u?.role === 'student';

const clean = (m) => ({
  message_id: m.message_id,
  from: m.from,
  to: m.to,
  kind: m.kind,
  subject: m.subject,
  body: m.body,
  student_id: m.student_id,
  created_at: m.created_at,
  read: m.read,
});

export async function sendMessage({ actor, store, to_user_id, kind = 'parent', subject = '', body, student_id = '', now = () => new Date() } = {}) {
  if (!actor || !actor.school_id || !actor.user_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (!MESSAGE_KINDS.includes(kind)) throw new EnrollmentError('invalid-argument', `kind must be ${MESSAGE_KINDS.join('|')}`);
  if (!String(body ?? '').trim()) throw new EnrollmentError('invalid-argument', 'body required');
  if (!to_user_id) throw new EnrollmentError('invalid-argument', 'to_user_id required');
  if (to_user_id === actor.user_id) throw new EnrollmentError('invalid-argument', 'cannot message yourself');
  if (isStudent(actor)) throw new EnrollmentError('permission-denied', 'students read messages but do not send');

  return store.runTransaction(async (tx) => {
    const target = await tx.get('users', to_user_id);
    if (!target) throw new EnrollmentError('not-found', 'recipient not found');
    if (target.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'recipient is not in your school');
    if (kind === 'teacher' && !(isStaff(actor) && isStaff(target))) throw new EnrollmentError('permission-denied', 'teacher messages are staff to staff');
    if (kind === 'parent' && !((isStaff(actor) || isParent(actor)) && (isStaff(target) || isParent(target)))) throw new EnrollmentError('permission-denied', 'parent messages are school to parent');
    if (student_id) {
      const student = await tx.get('students', student_id);
      if (!student) throw new EnrollmentError('not-found', 'student not found');
      if (student.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'student is not in your school');
      if (isParent(actor) && actor.student_id !== student_id) throw new EnrollmentError('permission-denied', 'parents may only refer to their own child');
    }
    const message = createMessage({ from: actor.user_id, to: to_user_id, body, kind, subject, student_id: student_id || undefined, created_at: now().toISOString() });
    const existing = await tx.get('messages', message.message_id);
    if (existing) throw new EnrollmentError('conflict', 'message already exists');
    const record = { ...message, school_id: actor.school_id };
    await tx.put('messages', message.message_id, record);
    return clean(record);
  });
}

export async function listMessages({ actor, store } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  let rows = (await store.list('messages')).filter((m) => m.school_id === actor.school_id);
  if (!isStaff(actor)) rows = rows.filter((m) => m.from === actor.user_id || m.to === actor.user_id);
  return rows
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .map(clean);
}
