// Pacific Atlantic School Management System — report card service (website).
//
// Builds one student's report card for one school on top of the report-card
// core (app/report-card.mjs). Staff may build any student's in their school;
// students and parents only their own linked student. Returns the report
// card plus its spreadsheet-compatible CSV.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { buildReportCard, reportCardToCsv } from './report-card.mjs';

const isAdmin = (u) => u?.account_kind === 'school' || u?.role === 'admin';
const isStaff = (u) => isAdmin(u) || u?.role === 'teacher';

export async function getReportCard({ actor, store, student_id, term = '' } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (!student_id) throw new EnrollmentError('invalid-argument', 'student_id required');
  const student = await store.getDoc('students', student_id);
  if (!student) throw new EnrollmentError('not-found', `student ${student_id} not found`);
  if (student.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'student is not in your school');
  if (!isStaff(actor) && actor.student_id !== student_id) throw new EnrollmentError('permission-denied', 'only your own report card');

  const grades = (await store.list('grades')).filter((g) => g.student_id === student_id);
  const report_card = buildReportCard(grades, student_id, term || null);
  return { report_card, csv: reportCardToCsv(report_card) };
}
