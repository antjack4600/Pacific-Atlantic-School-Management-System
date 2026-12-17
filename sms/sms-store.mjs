// SMS gradebook persistence (Task 3): teacher grade entry -> gradebook.
//
// Persists grades in top-level `/grades` docs using the Task-2 ruled Phase-1
// shape and the single Task-1 American grading authority (gradeFromPercent).
// Caller-supplied letter/passed/level are IGNORED; the store is the only
// grading authority. Per-class teacher scoping (deferred in Task 2) is enforced
// here: a teacher may write only for classes they teach (class.teacher_id ==
// own uid) and, when a roster exists, only for students on it. Admins have full
// access. Phase-1 grade docs carry NO class_id.

import { randomUUID } from 'node:crypto';
import { gradeFromPercent } from './grading.mjs';
import { isValidGrade } from './sms-types.mjs';
import { can } from '../app/roles.mjs'; // server-side role; no client role; no grading change
import { pickParentLink } from '../app/parent-link.mjs';

const GRADES_COLLECTION = 'grades';
const CLASSES_COLLECTION = 'classes';
const PARENTS_COLLECTION = 'parents';

const WRITE_ROLES = new Set(['teacher', 'admin']);
const READ_ROLES = new Set(['teacher', 'admin', 'student', 'parent']);

/** Error with a stable `code`, mirroring callable-function error codes. */
export class SmsError extends Error {
 constructor(code, message) {
 super(message);
 this.name = 'SmsError';
 this.code = code;
 }
}

function fail(code, message) {
 throw new SmsError(code, message);
}

function isNonEmptyString(value) {
 return typeof value === 'string' && value.length > 0;
}

/**
 * Create a gradebook store over a Firestore-compatible `db`.
 *
 * @param {{ db: object, now?: () => string }} options
 * db: Firestore-compatible client (db.collection(name).doc(id).get()/.set(...))
 * now: injectable timestamp source (ISO string); defaults to current time
 * @returns {{ submitGrade: Function, getGrades: Function }}
 */
export function createGradeStore(options = {}) {
 const opts = options || {};
 const db = opts.db;
 const now = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
 if (!db || typeof db.collection !== 'function') {
 throw new TypeError('createGradeStore requires a Firestore-compatible db');
 }

 /**
 * Submit one grade for a student in a class. Teacher or admin only.
 *
 * @param {object} input { student_id, class_id, score_percent, subject_id?, term?, teacher_id? }
 * caller-supplied letter/passed/level are ignored (single authority);
 * a teacher cannot claim another teacher's uid.
 * @param {{ uid: string, role: string }} actor caller identity (not client-supplied authority)
 * @returns {Promise<object>} persisted grade doc + grade_id
 */
 async function submitGrade(input = {}, actor = null) {
 const data = input || {};

 // Authentication + authorization (role checked server-side; admin full).
 if (!actor || !isNonEmptyString(actor.uid)) fail('unauthenticated', 'caller identity is required');
 const role = actor.role;
 if (!WRITE_ROLES.has(role)) fail('permission-denied', 'only a teacher or admin may submit grades');
 if (!can(actor, 'grade.submit', { type: 'grade' })) fail('permission-denied', 'server-side role check failed');

 // Input validation (single authority cannot rescue invalid input).
 const student_id = data.student_id;
 if (!isNonEmptyString(student_id)) fail('invalid-argument', 'student_id is required');
 const class_id = data.class_id;
 if (!isNonEmptyString(class_id)) fail('invalid-argument', 'class_id is required');
 const score_percent = data.score_percent;
 if (typeof score_percent !== 'number' || !Number.isFinite(score_percent) || score_percent < 0 || score_percent > 100) {
 fail('invalid-argument', 'score_percent must be a finite number 0-100');
 }

 // A teacher cannot claim another teacher's id (matches /grades rules).
 if (role === 'teacher' && data.teacher_id != null && data.teacher_id !== actor.uid) {
 fail('permission-denied', 'teacher writes are keyed to own uid');
 }

 // Class lookup + per-class scoping (Task 2 deferral resolved here).
 const classSnap = await db.collection(CLASSES_COLLECTION).doc(class_id).get();
 if (!classSnap.exists) fail('not-found', `class ${class_id} not found`);
 const cls = classSnap.data() || {};

 if (role === 'teacher') {
 if (!(await teacherUidMatches(db, cls.teacher_id, actor.uid))) fail('permission-denied', 'teacher may only grade classes they teach');
 // Roster check when a roster array is present; classes without a roster
 // yet (documented Phase-1 gap) are not blocked. An explicitly empty
 // roster blocks every student (consistent with read scoping).
 if (Array.isArray(cls.student_ids) && !cls.student_ids.includes(student_id)) {
 fail('permission-denied', 'student is not on the class roster');
 }
 }

 // Single authority: derive denormalized letter/passed/level.
 const authoritative = gradeFromPercent(score_percent); // { letter, passed, level }

 const subject_id = data.subject_id != null ? data.subject_id : (cls.subject_id != null ? cls.subject_id : null);
 const teacher_id = role === 'teacher'
 ? actor.uid
 : (data.teacher_id != null ? data.teacher_id : (cls.teacher_id != null ? cls.teacher_id : null));

 const grade = {
 student_id,
 teacher_id,
 score_percent,
 letter: authoritative.letter,
 passed: authoritative.passed,
 level: authoritative.level,
 graded_by: actor.uid,
 graded_at: now(),
 };
 if (subject_id != null) grade.subject_id = subject_id;
 if (data.term != null) grade.term = data.term;

 // Schema validation + authority check before writing (defense in depth).
 if (!isValidGrade(grade)) fail('invalid-argument', 'constructed grade failed schema validation');

 const grade_id = randomUUID(); // shared `external_ref_id` + result reservation prevents duplicate; no `.set` + no overwriting. `.create` atomic.
 const ref=db.collection(GRADES_COLLECTION).doc(grade_id); if(typeof ref.create!=='function') fail('invalid-argument','atomic `.create` required'); await ref.create({ ...grade });
 return { grade_id, ...grade };
 }

 /**
 * Read grades. Scoped per role:
 * teacher -> own grades only; admin -> full + filters;
 * student -> own; parent -> linked child only.
 * Newest first by graded_at.
 *
 * @param {object} filters { student_id?, teacher_id?, subject_id?, term? }
 * @param {{ uid: string, role: string }} actor
 * @returns {Promise<{ grades: object[] }>}
 */
 async function getGrades(filters = {}, actor = null) {
 const f = filters || {};

 if (!actor || !isNonEmptyString(actor.uid)) fail('unauthenticated', 'caller identity is required');
 const role = actor.role;
 if (!READ_ROLES.has(role)) fail('permission-denied', 'unknown role');
 if (!can(actor, 'grade.read', { type: 'grade' })) fail('permission-denied', 'server-side role check failed');

 const scope = {};

 if (role === 'teacher') {
 // A teacher cannot widen scope to another teacher or an unknown student.
 if (f.teacher_id != null && f.teacher_id !== actor.uid) fail('permission-denied', 'cannot read another teacher\'s gradebook');
 scope.teacher_id = actor.uid;
 if (f.student_id != null) {
 if (!(await teacherCanAccessStudent(db, actor.uid, f.student_id))) fail('permission-denied', 'student is not in your classes');
 scope.student_id = f.student_id;
 }
 } else if (role === 'student') {
 if (f.student_id != null && f.student_id !== actor.uid) fail('permission-denied', 'students read their own grades only');
 scope.student_id = actor.uid;
 } else if (role === 'parent') {
 // /parents docs are keyed by parent_id with a uid field (or by uid); accept both.
 const pSnap = await db.collection(PARENTS_COLLECTION).get();
 const pRows = (pSnap && Array.isArray(pSnap.docs) ? pSnap.docs : []).map((d) => ({ ...((d.data ? d.data() : d) || {}), id: d.id }));
 const pLink = pickParentLink(pRows, actor.uid);
 const childId = pLink ? pLink.student_id : null;
 if (!isNonEmptyString(childId)) fail('permission-denied', 'no linked child');
 if (f.student_id != null && f.student_id !== childId) fail('permission-denied', 'parents read their own child only');
 scope.student_id = childId;
 } else { // admin
 if (f.student_id != null) scope.student_id = f.student_id;
 if (f.teacher_id != null) scope.teacher_id = f.teacher_id;
 }

 // Common additional filters.
 if (f.subject_id != null) scope.subject_id = f.subject_id;
 if (f.term != null) scope.term = f.term;

 const snap = await db.collection(GRADES_COLLECTION).get();
 let grades = snap.docs.map((doc) => ({ ...(doc.data() || {}), grade_id: doc.id }));

 grades = grades.filter((g) =>
 (scope.teacher_id == null || g.teacher_id === scope.teacher_id)
 && (scope.student_id == null || g.student_id === scope.student_id)
 && (scope.subject_id == null || g.subject_id === scope.subject_id)
 && (scope.term == null || g.term === scope.term)
 && isValidGrade(g));

 // Newest first by graded_at.
 grades.sort((a, b) => String(b.graded_at ?? '').localeCompare(String(a.graded_at ?? '')));

 return { grades };
 }

 return { submitGrade, getGrades };
}

/**
 * `teacher_id` (school id) and `uid` (auth id) are distinct; `uid!==teacher_id` allowed.
 * Trusted grading: class.teacher_id matches server uid OR a teacher `uid` mapping.
 */
async function teacherUidMatches(db, classTeacherId, actorUid) {
 const clsTeacher = String(classTeacherId ?? '').trim();
 const uid = String(actorUid ?? '').trim();
 if (!clsTeacher || !uid) return false;
 if (clsTeacher === uid) return true;
 try {
  const snap = await db.collection('teachers').get();
  for (const d of (snap && Array.isArray(snap.docs) ? snap.docs : [])) {
   const data = (d.data ? d.data() : d) || {};
   const teacher_id = String(data.teacher_id ?? d.id ?? '').trim();
   const teacherUid = String(data.uid ?? '').trim();
   if ((teacher_id === clsTeacher || String(d.id ?? '').trim() === clsTeacher) && teacherUid === uid) return true;
  }
 } catch { /* no mapping */ }
 return false;
}

async function teacherCanAccessStudent(db, teacherUid, studentId) {
 // Consistent with the write rule. Accessible if any class this teacher teaches
 // has a roster array containing the student (an explicitly empty roster does
 // not grant access; a class without a roster array does not itself grant
 // arbitrary-student filtering), OR the teacher already has a grade recorded
 // for this student (covers classes without a roster yet).
 const classSnap = await db.collection(CLASSES_COLLECTION).where('teacher_id', '==', teacherUid).get();
 for (const doc of classSnap.docs) {
 const cls = doc.data() || {};
 if (Array.isArray(cls.student_ids) && cls.student_ids.includes(studentId)) return true;
 }
 const gradeSnap = await db.collection(GRADES_COLLECTION).where('teacher_id', '==', teacherUid).get();
 return gradeSnap.docs.some((doc) => (doc.data() || {}).student_id === studentId);
}
