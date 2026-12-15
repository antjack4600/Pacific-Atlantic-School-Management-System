// Pacific Atlantic School Management System — analytics service (website).
//
// Class Glasses-parity analytics over one school's scoped data, built on the
// pure analytics core (app/analytics.mjs). Staff get school/class/student
// aggregates; students and parents get only their own comparison against
// class and school averages (privacy-preserving: no other student's rows are
// ever returned). All reads are filtered to the actor's school.

import { EnrollmentError } from './school-enrollment-service.mjs';
import {
  recordPercent, scoreSummary, letterDistribution, studentAverages, rankStudent,
  studentPercentile, schoolAverage, termTrends, groupBreakdown, attendanceBreakdown, staffingRatio,
} from './analytics.mjs';

const isAdmin = (u) => u?.account_kind === 'school' || u?.role === 'admin';
const isStaff = (u) => isAdmin(u) || u?.role === 'teacher';

export async function getAnalytics({ actor, store } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  const school_id = actor.school_id;
  const [allStudents, allClasses, allGrades, allAttendance, allTeachers] = await Promise.all(['students', 'classes', 'grades', 'attendance', 'teachers'].map((c) => store.list(c)));
  const students = allStudents.filter((s) => s.school_id === school_id);
  const classes = allClasses.filter((c) => c.school_id === school_id);
  const teachers = allTeachers.filter((t) => t.school_id === school_id);
  const studentIds = new Set(students.map((s) => s.student_id));
  const classIds = new Set(classes.map((c) => c.class_id));
  const grades = allGrades.filter((g) => studentIds.has(g.student_id));
  const attendance = allAttendance.filter((a) => classIds.has(a.class_id));
  const classByStudent = new Map(students.map((s) => [s.student_id, s.class_id]));
  const classById = new Map(classes.map((c) => [c.class_id, c]));
  const records = grades.map((g) => ({ ...g, class_id: classByStudent.get(g.student_id) || '' }));

  if (!isStaff(actor)) {
    const student_id = actor.student_id;
    if (!student_id) throw new EnrollmentError('permission-denied', 'no linked student');
    const class_id = classByStudent.get(student_id) || '';
    const rank = rankStudent(records, student_id);
    return {
      role: actor.role === 'parent' ? 'parent' : 'student',
      me: {
        student_id,
        average: rank.average,
        percentile: studentPercentile(records, { student_id }),
        rank: rank.rank,
        totalStudents: rank.total,
        classAverage: schoolAverage(records.filter((r) => r.class_id === class_id)),
        schoolAverage: schoolAverage(records),
        terms: termTrends(records, student_id, class_id, school_id),
      },
    };
  }

  const summary = scoreSummary(records.map(recordPercent).filter((v) => v != null));
  const letters = letterDistribution(records);
  return {
    role: isAdmin(actor) ? 'school' : 'teacher',
    school: { average: summary.average, median: summary.median, passRate: summary.passRate, gradeCount: summary.count, letters: letters.letterDistribution },
    attendance: attendanceBreakdown(attendance),
    staffingRatio: staffingRatio(students, teachers, { school_id }),
    classes: groupBreakdown(records, (r) => r.class_id, (r) => classById.get(r.class_id)?.name || r.class_id)
      .map((c) => ({ class_id: c.id, name: c.name, studentCount: c.studentCount, gradeCount: c.gradeCount, average: c.average, passRate: c.passRate })),
    students: studentAverages(records).map((s) => ({ student_id: s.studentId, average: s.average, gradeCount: s.gradeCount })),
  };
}
