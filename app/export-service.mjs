// Pacific Atlantic School Management System — export service (website).
//
// Spreadsheet-compatible CSV exports of the tables the signed-in actor can
// already read. It composes the role-scoped list services, so an export never
// widens what a role may see (a student exports only their own rows; another
// school exports headers only).

import { EnrollmentError } from './school-enrollment-service.mjs';
import { listGrades } from './gradebook-service.mjs';
import { listAttendance } from './attendance-service.mjs';
import { listFinanceEntries } from './finance-service.mjs';
import { listPayroll } from './payroll-service.mjs';
import { listStaffAttendance } from './staff-attendance-service.mjs';
import { gradesToCsv, csvEscape } from './gradebook-export.mjs';
import { financeToCsv } from './finance-export.mjs';
import { payrollToCsv } from './payroll.mjs';
import { listRosterStudents, exportPedalionRoster } from './roster-service.mjs';

export { exportPedalionRoster };

export const EXPORT_TYPES = ['grades', 'attendance', 'finance', 'payroll', 'staff_attendance'];

function tableToCsv(cols, rows) {
  const out = [cols.join(',')];
  for (const r of rows || []) out.push(cols.map((c) => csvEscape(r[c])).join(','));
  return out.join('\r\n') + '\r\n';
}

export async function exportCsv({ actor, store, type } = {}) {
  if (!EXPORT_TYPES.includes(type)) throw new EnrollmentError('invalid-argument', `type must be ${EXPORT_TYPES.join('|')}`);
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (type === 'grades') return gradesToCsv(await listGrades({ actor, store }));
  if (type === 'finance') return financeToCsv((await listFinanceEntries({ actor, store })).entries);
  if (type === 'payroll') return payrollToCsv(await listPayroll({ actor, store }));
  if (type === 'attendance') return tableToCsv(['attendance_id', 'student_id', 'class_id', 'status', 'date', 'taken_at'], await listAttendance({ actor, store }));
  return tableToCsv(['attendance_id', 'staff_id', 'check_in_at', 'check_out_at', 'hours'], await listStaffAttendance({ actor, store }));
}
