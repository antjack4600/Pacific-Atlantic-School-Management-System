// Pacific Atlantic School Management System — school dashboard + account management.
//
// Server-side reads/writes for the signed-in school account:
//  - getSchoolSummary: role-scoped view of the school (school account + teacher see
//    the school; student/parent see only their own record).
//  - changeAccountCredentials: the school account changes a username/password for
//    itself or one of its linked people (never another school's), keeping the Auth
//    login (synthetic email) in sync through an injected auth adapter.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { canManageUsers, hashPassword, validatePassword, validateSchoolUsername, verifyPassword } from './school-accounts.mjs';
import { schoolLoginEmail } from './school-auth.mjs';

const isStaffView = (actor) => actor?.account_kind === 'school' || actor?.role === 'teacher' || actor?.role === 'admin';

export async function getSchoolSummary(store, { actor } = {}) {
  if (!actor || typeof actor.school_id !== 'string' || !actor.school_id) throw new EnrollmentError('permission-denied', 'school account required');
  const school_id = actor.school_id;
  const [users, teachers, classes, students, parents] = await Promise.all(['users', 'teachers', 'classes', 'students', 'parents'].map((c) => store.list(c)));
  const usernameById = new Map(users.map((u) => [u.user_id, u.username]));
  const schoolTeachers = teachers.filter((t) => t.school_id === school_id);
  const schoolClasses = classes.filter((c) => c.school_id === school_id);
  const schoolStudents = students.filter((s) => s.school_id === school_id);
  const schoolParents = parents.filter((p) => p.school_id === school_id);

  if (!isStaffView(actor)) {
    // student/parent: only their own linked record, and only its class link.
    const own = schoolStudents.filter((s) => s.user_id === actor.user_id || s.uid === actor.user_id || s.student_id === actor.student_id);
    return {
      school_id,
      school_account_id: actor.user_id || '',
      counts: { teachers: 0, classes: 0, students: own.length },
      teachers: [],
      classes: [...new Set(own.map((s) => s.class_id))].map((class_id) => ({ class_id })),
      students: own.map((s) => ({ student_id: s.student_id, name: s.name, class_id: s.class_id, user_id: s.uid || s.user_id || '', username: usernameById.get(s.uid || s.user_id) || '' })),
    };
  }

  return {
    school_id,
    school_account_id: actor.user_id || '',
    counts: { teachers: schoolTeachers.length, classes: schoolClasses.length, students: schoolStudents.length },
    teachers: schoolTeachers.map((t) => ({ teacher_id: t.teacher_id, name: t.name, subject_id: t.subject_id, user_id: t.uid || '', username: usernameById.get(t.uid) || '' })),
    classes: schoolClasses.map((c) => ({ class_id: c.class_id, name: c.name, grade_level: c.grade_level, teacher_id: c.teacher_id, student_count: Array.isArray(c.student_ids) ? c.student_ids.length : 0 })),
    students: schoolStudents.map((s) => ({ student_id: s.student_id, name: s.name, class_id: s.class_id, user_id: s.uid || s.user_id || '', username: usernameById.get(s.uid || s.user_id) || '' })),
    parents: schoolParents.map((p) => ({ parent_id: p.parent_id, name: p.name, student_id: p.student_id, user_id: p.uid || '', username: usernameById.get(p.uid) || '' })),
  };
}

export async function changeAccountCredentials({ actor, store, auth, target_user_id, new_username, new_password } = {}) {
  if (!canManageUsers(actor)) throw new EnrollmentError('permission-denied', 'school account required');
  if (!target_user_id) throw new EnrollmentError('invalid-argument', 'target_user_id required');
  const usernameCheck = validateSchoolUsername(new_username);
  if (!new_username || !usernameCheck.ok) throw new EnrollmentError('invalid-argument', usernameCheck.errors.join('; ') || 'username required');
  const passwordCheck = validatePassword(new_password);
  if (!passwordCheck.ok) throw new EnrollmentError('invalid-argument', passwordCheck.errors.join('; '));

  const previous = await store.runTransaction(async (tx) => {
    const target = await tx.get('users', target_user_id);
    if (!target) throw new EnrollmentError('not-found', 'user not found');
    const mine = target.user_id === actor.user_id || (target.linked_school_account && target.linked_school_account === actor.user_id);
    if (!mine || (target.school_id && target.school_id !== actor.school_id)) throw new EnrollmentError('permission-denied', 'user is not in your school');
    const users = await tx.list('users');
    if (users.some((u) => u.username === new_username && u.user_id !== target_user_id)) throw new EnrollmentError('conflict', `username ${new_username} already exists`);
    const { password_hash, password_salt } = hashPassword(new_password);
    const prev = { username: target.username, password_hash: target.password_hash, password_salt: target.password_salt };
    await tx.update('users', target_user_id, { username: new_username, password_hash, password_salt });
    return prev;
  });

  if (auth && typeof auth.updateUser === 'function') {
    try {
      await auth.updateUser(target_user_id, { email: schoolLoginEmail(new_username), password: new_password });
    } catch {
      // No divergence: the system of record keeps the old credentials if Auth could not change.
      await store.runTransaction(async (tx) => { await tx.update('users', target_user_id, previous); });
      throw new EnrollmentError('conflict', 'auth update failed; the stored change was reverted');
    }
  }
  return { status: 'updated', user_id: target_user_id, username: new_username };
}

/** A signed-in account changes its OWN password (current password required); clears must_change_password. */
export async function changeOwnPassword({ actor, store, auth, current_password, new_password } = {}) {
  if (!actor || !actor.school_id || !actor.user_id) throw new EnrollmentError('permission-denied', 'signed-in account required');
  const check = validatePassword(new_password);
  if (!new_password || !check.ok) throw new EnrollmentError('invalid-argument', check.errors.join('; ') || 'new password required');

  await store.runTransaction(async (tx) => {
    const doc = await tx.get('users', actor.user_id);
    if (!doc) throw new EnrollmentError('not-found', 'user not found');
    if (!verifyPassword(doc, String(current_password ?? ''))) throw new EnrollmentError('permission-denied', 'current password is wrong');
    await tx.update('users', actor.user_id, { ...hashPassword(new_password), must_change_password: false });
  });

  if (auth && typeof auth.updateUser === 'function') await auth.updateUser(actor.user_id, { password: new_password });
  return { status: 'updated' };
}

/**
 * Record a school's account-deletion request (the operator performs the
 * deletion after the retention check). Idempotent; school admin only.
 * @returns {Promise<{status: string, school_id: string, requested_at: string}>}
 */
export async function requestAccountDeletion(store, { actor, now = () => new Date() } = {}) {
  if (!actor || typeof actor.school_id !== 'string' || !actor.school_id) throw new EnrollmentError('permission-denied', 'school account required');
  if (!(actor.account_kind === 'school' || actor.role === 'admin')) throw new EnrollmentError('permission-denied', 'school admin required');
  const at = now().toISOString();
  return store.runTransaction(async (tx) => {
    const school = await tx.get('schools', actor.school_id);
    if (!school) throw new EnrollmentError('not-found', 'school not found');
    if (school.deletion_requested_at) return { status: 'deletion-requested', school_id: actor.school_id, requested_at: school.deletion_requested_at };
    await tx.update('schools', actor.school_id, { deletion_requested_at: at, deletion_requested_by: actor.user_id || '' });
    return { status: 'deletion-requested', school_id: actor.school_id, requested_at: at };
  });
}
