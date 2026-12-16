// Pacific Atlantic School Management System — import service (website).
//
// Grades CSV import for one school. It reuses the desktop import engine's
// parsing + row validation (app/data-import.mjs: parseCsv, importRows) and
// writes every row through the gradebook service, so the single grading
// authority still derives letter/passed/level. Every row is validated before
// the first write: one bad row rejects the whole import (nothing written).

import { EnrollmentError } from './school-enrollment-service.mjs';
import { parseCsv, importRows } from './data-import.mjs';
import { recordGrade } from './gradebook-service.mjs';

export const IMPORT_WEB_TYPES = ['grades'];

const STAFF_ROLES = ['admin', 'teacher'];

export async function importGradesCsv({ actor, store, csv } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (!STAFF_ROLES.includes(actor.role)) throw new EnrollmentError('permission-denied', 'staff account required');
  if (typeof csv !== 'string' || !csv.trim()) throw new EnrollmentError('invalid-argument', 'csv required');

  const rows = parseCsv(csv);
  if (rows.length === 0) throw new EnrollmentError('invalid-argument', 'no data rows');

  const base = await importRows('grades', rows, { now: () => new Date().toISOString() });
  const errors = (base.errors || []).map((e) => String(e.error));
  const students = (await store.list('students')).filter((s) => s.school_id === actor.school_id);
  const byId = new Map(students.map((s) => [String(s.student_id).toLowerCase(), s.student_id]));
  const planned = [];
  for (const r of base.valid || []) {
    const canonical = byId.get(String(r.student_id || '').toLowerCase());
    if (!canonical) { errors.push(`student not in your school: ${r.student_id}`); continue; }
    if (!r.subject_id) { errors.push('subject_id required'); continue; }
    planned.push({ student_id: canonical, subject_id: r.subject_id, score_percent: Number(r.score_percent), term: r.term || '' });
  }
  if (errors.length) throw new EnrollmentError('invalid-argument', `no rows imported: ${errors.slice(0, 5).join('; ')}`);

  let imported = 0;
  for (const g of planned) { await recordGrade({ actor, store, ...g }); imported++; }
  return { status: 'imported', type: 'grades', imported, total: rows.length };
}
