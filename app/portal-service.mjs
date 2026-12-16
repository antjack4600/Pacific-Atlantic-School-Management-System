// Pacific Atlantic School Management System — portal views.
//
// One role-scoped read model for the website portals:
//  - school account + teacher: the whole school (classes, students, grades, attendance)
//  - student: only themselves (their class, grades, attendance)
//  - parent: only their linked child
// It composes the already-scoped services; it never widens what they return.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { getSchoolSummary } from './school-dashboard.mjs';
import { listGrades } from './gradebook-service.mjs';
import { listAttendance } from './attendance-service.mjs';
import { listMessages } from './messaging-service.mjs';
import { listFinanceEntries } from './finance-service.mjs';
import { listPayroll } from './payroll-service.mjs';
import { listStaffAttendance } from './staff-attendance-service.mjs';
import { getAnalytics } from './analytics-service.mjs';

export async function getPortal({ actor, store } = {}) {
  if (!actor || typeof actor.school_id !== 'string' || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  const summary = await getSchoolSummary(store, { actor });
  const [grades, attendance, messages, finance, payroll, staff_attendance, analytics] = await Promise.all([
    listGrades({ actor, store }),
    listAttendance({ actor, store }),
    listMessages({ actor, store }),
    listFinanceEntries({ actor, store }),
    listPayroll({ actor, store }),
    listStaffAttendance({ actor, store }),
    getAnalytics({ actor, store }),
  ]);

  const isStaff = actor.account_kind === 'school' || actor.role === 'teacher' || actor.role === 'admin';
  if (isStaff) {
    return {
      role: actor.account_kind === 'school' || actor.role === 'admin' ? 'school' : 'teacher',
      school_id: summary.school_id,
      counts: summary.counts,
      classes: summary.classes,
      students: summary.students,
      grades,
      attendance,
      messages,
      finance,
      payroll,
      staff_attendance,
      analytics,
    };
  }

  return {
    role: actor.role === 'parent' ? 'parent' : 'student',
    school_id: summary.school_id,
    student: summary.students[0] || null,
    classes: summary.classes,
    grades,
    attendance,
    messages,
    finance,
    payroll,
    staff_attendance,
    analytics,
  };
}
