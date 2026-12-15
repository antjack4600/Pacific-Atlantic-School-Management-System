import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordGrade } from '../app/gradebook-service.mjs';
import { recordAttendance } from '../app/attendance-service.mjs';
import { getPortal } from '../app/portal-service.mjs';
import { sendMessage } from '../app/messaging-service.mjs';
import { recordFinanceEntry } from '../app/finance-service.mjs';
import { recordPayroll } from '../app/payroll-service.mjs';
import { checkInStaff } from '../app/staff-attendance-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function seeded() {
  const store = createMemoryStore();
  const nextUid = seq();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }, { name: 'Thiri Win', class_id: 'grade-1-kangaroo' }],
    parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: nextUid });
  const school = await store.findUserByUsername('StardomYangon');
  const teacher = (await store.listUsers('teacher'))[0];
  const student = (await store.listUsers('student')).find((u) => u.student_id === 'STU-0001');
  const parent = (await store.listUsers('parent'))[0];
  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 85 });
  await recordGrade({ actor: school, store, student_id: 'STU-0002', subject_id: 'math', score_percent: 60 });
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: 'STU-0001', status: 'present', date: '2026-12-13' });
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: 'STU-0002', status: 'absent', date: '2026-12-13' });
  return { store, school, teacher, student, parent };
}

test('teacher portal sees the whole school', async () => {
  const { store, teacher } = await seeded();
  const out = await getPortal({ actor: teacher, store });
  assert.equal(out.role, 'teacher');
  assert.deepEqual(out.counts, { teachers: 1, classes: 1, students: 2 });
  assert.equal(out.grades.length, 2);
  assert.equal(out.attendance.length, 2);
  assert.ok(!JSON.stringify(out).includes('password'));
});

test('student portal sees only themselves', async () => {
  const { store, student } = await seeded();
  const out = await getPortal({ actor: student, store });
  assert.equal(out.role, 'student');
  assert.equal(out.student.student_id, 'STU-0001');
  assert.equal(out.grades.length, 1);
  assert.equal(out.grades[0].student_id, 'STU-0001');
  assert.equal(out.attendance.length, 1);
  assert.equal(out.attendance[0].status, 'present');
  assert.equal(out.students, undefined, 'no roster in the student portal');
});

test('parent portal sees their linked child only', async () => {
  const { store, parent } = await seeded();
  const out = await getPortal({ actor: parent, store });
  assert.equal(out.role, 'parent');
  assert.equal(out.student.student_id, 'STU-0001');
  assert.equal(out.grades.length, 1);
  assert.equal(out.attendance.length, 1);
});

test('portal includes role-scoped messages', async () => {
  const { store, school, teacher, student, parent } = await seeded();
  await sendMessage({ actor: teacher, store, to_user_id: parent.user_id, kind: 'parent', body: 'For the parent' });
  await sendMessage({ actor: teacher, store, to_user_id: school.user_id, kind: 'teacher', body: 'For the school' });
  assert.equal((await getPortal({ actor: school, store })).messages.length, 2);
  assert.deepEqual((await getPortal({ actor: parent, store })).messages.map((m) => m.body), ['For the parent']);
  assert.equal((await getPortal({ actor: student, store })).messages.length, 0);
});

test('portal includes role-scoped finance', async () => {
  const { store, school, student, parent } = await seeded();
  await recordFinanceEntry({ actor: school, store, student_id: 'STU-0001', amount: 25, type: 'charge' });
  assert.equal((await getPortal({ actor: school, store })).finance.totals.balance, 25);
  assert.equal((await getPortal({ actor: student, store })).finance.totals.balance, 25);
  assert.equal((await getPortal({ actor: parent, store })).finance.totals.balance, 25);
});

test('portal includes role-scoped payroll', async () => {
  const { store, school, teacher, student } = await seeded();
  await recordPayroll({ actor: school, store, staff_id: teacher.user_id, base_amount: 500 });
  assert.equal((await getPortal({ actor: school, store })).payroll.length, 1);
  assert.equal((await getPortal({ actor: teacher, store })).payroll.length, 1);
  assert.equal((await getPortal({ actor: student, store })).payroll.length, 0);
});

test('portal includes role-scoped staff attendance', async () => {
  const { store, school, teacher, student } = await seeded();
  await checkInStaff({ actor: teacher, store });
  assert.equal((await getPortal({ actor: school, store })).staff_attendance.length, 1);
  assert.equal((await getPortal({ actor: teacher, store })).staff_attendance.length, 1);
  assert.equal((await getPortal({ actor: student, store })).staff_attendance.length, 0);
});

test('portal includes role-scoped analytics', async () => {
  const { store, teacher, student } = await seeded();
  const staff = await getPortal({ actor: teacher, store });
  assert.equal(staff.analytics.role, 'teacher');
  assert.equal(staff.analytics.school.average, 72.5);
  const own = await getPortal({ actor: student, store });
  assert.equal(own.analytics.role, 'student');
  assert.equal(own.analytics.me.average, 85);
});

test('portal requires a school-scoped actor', async () => {
  await assert.rejects(getPortal({ actor: { role: 'student' }, store: createMemoryStore() }), (e) => e.code === 'permission-denied');
});
