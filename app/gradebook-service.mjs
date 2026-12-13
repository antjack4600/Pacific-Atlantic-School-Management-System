// Pacific Atlantic School Management System — gradebook service.
//
// Records and lists grades for one school. The single grading authority
// (sms/grading.mjs gradeFromPercent) derives letter/passed/level; callers can
// never supply them. Staff (school account or teacher) write; students and
// parents read only their own grades.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { gradeFromPercent } from '../sms/grading.mjs';

const STAFF_ROLES = ['admin', 'teacher'];

export async function recordGrade({ actor, store, student_id, subject_id, score_percent, term = '', now = () => new Date().toISOString() } = {}) {
  if (!actor || !actor.school_id || !STAFF_ROLES.includes(actor.role)) throw new EnrollmentError('permission-denied', 'staff account required');
  if (!student_id) throw new EnrollmentError('invalid-argument', 'student_id required');
  if (!subject_id) throw new EnrollmentError('invalid-argument', 'subject_id required');
  if (typeof score_percent !== 'number' || !Number.isFinite(score_percent) || score_percent < 0 || score_percent > 100) throw new EnrollmentError('invalid-argument', 'score_percent must be a number 0-100');
  const derived = gradeFromPercent(score_percent); // throws for invalid input; never trust caller letter/passed/level
  return store.runTransaction(async (tx) => {
    const student = await tx.get('students', student_id);
    if (!student) throw new EnrollmentError('not-found', `student ${student_id} not found`);
    if (student.school_id && student.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'student is not in your school');
    const grades = await tx.list('grades');
    let n = grades.length + 1;
    let grade_id;
    do { grade_id = `GR-${String(n).padStart(5, '0')}`; n += 1; } while (grades.some((g) => g.grade_id === grade_id));
    const record = {
      grade_id,
      student_id,
      class_id: student.class_id || '', // record context only; not part of the grade shape callers send
      subject_id: String(subject_id),
      score_percent,
      letter: derived.letter,
      passed: derived.passed,
      level: derived.level,
      term: String(term ?? ''),
      teacher_id: actor.teacher_id || '',
      graded_by: actor.user_id || actor.uid || '',
      graded_at: now(),
    };
    await tx.put('grades', grade_id, record);
    return { status: 'created', grade_id, letter: record.letter, passed: record.passed, level: record.level, score_percent };
  });
}

export async function listGrades({ actor, store, class_id = '', student_id = '' } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  const students = (await store.list('students')).filter((s) => s.school_id === actor.school_id);
  const byId = new Map(students.map((s) => [s.student_id, s]));
  let rows = (await store.list('grades')).filter((g) => byId.has(g.student_id));
  if (actor.role === 'student' || actor.role === 'parent') rows = rows.filter((g) => actor.student_id && g.student_id === actor.student_id);
  if (class_id) rows = rows.filter((g) => byId.get(g.student_id)?.class_id === class_id);
  if (student_id) rows = rows.filter((g) => g.student_id === student_id);
  return rows.map((g) => ({ student_id: g.student_id, subject_id: g.subject_id, score_percent: g.score_percent, letter: g.letter, passed: g.passed, level: g.level, term: g.term, graded_at: g.graded_at }));
}
