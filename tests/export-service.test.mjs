import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordGrade } from '../app/gradebook-service.mjs';
import { recordAttendance } from '../app/attendance-service.mjs';
import { recordFinanceEntry } from '../app/finance-service.mjs';
import { recordPayroll } from '../app/payroll-service.mjs';
import { checkInStaff } from '../app/staff-attendance-service.mjs';
import { exportCsv, EXPORT_TYPES } from '../app/export-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function seeded() {
  const store = createMemoryStore();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }, { name: 'Thiri Win', class_id: 'grade-1-kangaroo' }],
  }, { store, rng: () => 0.42, makeUid: seq() });
  const school = await store.findUserByUsername('StardomYangon');
  const teacher = (await store.listUsers('teacher'))[0];
  const students = await store.listUsers('student');
  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 80, term: 'Term 1' });
  await recordGrade({ actor: school, store, student_id: 'STU-0002', subject_id: 'math', score_percent: 60, term: 'Term 1' });
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: 'STU-0001', status: 'present', date: '2026-12-15' });
  await recordFinanceEntry({ actor: school, store, student_id: 'STU-0001', amount: 100, type: 'charge' });
  await recordPayroll({ actor: school, store, staff_id: teacher.user_id, base_amount: 500 });
  await checkInStaff({ actor: teacher, store });
  return { store, school, teacher, students };
}

test('staff exports every table as CSV with a header and scoped rows', async () => {
  const { store, school } = await seeded();
  assert.deepEqual(EXPORT_TYPES, ['grades', 'attendance', 'finance', 'payroll', 'staff_attendance']);
  const grades = await exportCsv({ actor: school, store, type: 'grades' });
  assert.ok(grades.startsWith('student_id,subject_id,term,score_percent,letter'));
  assert.ok(grades.includes('STU-0001') && grades.includes('STU-0002'));
  const attendance = await exportCsv({ actor: school, store, type: 'attendance' });
  assert.ok(attendance.startsWith('attendance_id,student_id,class_id,status,date'));
  assert.ok(attendance.includes('present'));
  const finance = await exportCsv({ actor: school, store, type: 'finance' });
  assert.ok(finance.split('\r\n').filter(Boolean).length >= 2);
  const payroll = await exportCsv({ actor: school, store, type: 'payroll' });
  assert.ok(payroll.startsWith('payroll_id'));
  const staff = await exportCsv({ actor: school, store, type: 'staff_attendance' });
  assert.ok(staff.includes('hours'));
});

test('exports never widen: student gets own grades only, no payroll/staff rows; other school gets headers only', async () => {
  const { store, school, students } = await seeded();
  const mine = await exportCsv({ actor: students[0], store, type: 'grades' });
  assert.ok(mine.includes('STU-0001'));
  assert.ok(!mine.includes('STU-0002'));
  assert.equal((await exportCsv({ actor: students[0], store, type: 'payroll' })).trim().split('\r\n').length, 1);
  assert.equal((await exportCsv({ actor: students[0], store, type: 'staff_attendance' })).trim().split('\r\n').length, 1);
  const other = { ...school, user_id: 'uid-x', school_id: 'other-school' };
  assert.equal((await exportCsv({ actor: other, store, type: 'grades' })).trim().split('\r\n').length, 1);
  await assert.rejects(exportCsv({ actor: school, store, type: 'nope' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(exportCsv({ actor: { role: 'teacher' }, store, type: 'grades' }), (e) => e.code === 'permission-denied');
});
