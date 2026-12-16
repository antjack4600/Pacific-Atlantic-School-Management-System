import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { checkInStaff, checkOutStaff, listStaffAttendance } from '../app/staff-attendance-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function enrolled() {
  const store = createMemoryStore();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }],
    parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: seq() });
  const school = await store.findUserByUsername('StardomYangon');
  const teacher = (await store.listUsers('teacher'))[0];
  const student = (await store.listUsers('student'))[0];
  const parent = (await store.listUsers('parent'))[0];
  return { store, school, teacher, student, parent };
}

const at = (iso) => () => new Date(iso);

test('teacher checks in and out: one record closed with hours; second checkout is a duplicate; a new check-in is a new record', async () => {
  const { store, teacher } = await enrolled();
  const inn = await checkInStaff({ actor: teacher, store, now: at('2026-12-15T08:00:00Z') });
  assert.equal(inn.status, 'created');
  const open = await store.getDoc('staff_attendance', inn.attendance_id);
  assert.equal(open.staff_id, teacher.user_id);
  assert.equal(open.check_out_at, undefined);
  const out = await checkOutStaff({ actor: teacher, store, attendance_id: inn.attendance_id, now: at('2026-12-15T12:30:00Z') });
  assert.equal(out.status, 'closed');
  assert.equal(out.hours, 4.5);
  assert.equal((await checkOutStaff({ actor: teacher, store, attendance_id: inn.attendance_id, now: at('2026-12-15T13:00:00Z') })).status, 'duplicate');
  assert.equal((await store.getDoc('staff_attendance', inn.attendance_id)).check_out_at, '2026-12-15T12:30:00.000Z', 'never overwritten');
  const again = await checkInStaff({ actor: teacher, store, now: at('2026-12-16T08:00:00Z') });
  assert.notEqual(again.attendance_id, inn.attendance_id);
});

test('admin checks in other staff; teacher cannot act for others; students and parents are rejected; reads are scoped', async () => {
  const { store, school, teacher, student, parent } = await enrolled();
  const admin = await checkInStaff({ actor: school, store, staff_id: school.user_id, now: at('2026-12-15T08:00:00Z') });
  assert.equal(admin.status, 'created');
  await assert.rejects(checkInStaff({ actor: teacher, store, staff_id: school.user_id }), (e) => e.code === 'permission-denied');
  await assert.rejects(checkInStaff({ actor: student, store }), (e) => e.code === 'permission-denied');
  await assert.rejects(checkInStaff({ actor: parent, store }), (e) => e.code === 'permission-denied');
  await checkInStaff({ actor: teacher, store, now: at('2026-12-15T09:00:00Z') });
  assert.equal((await listStaffAttendance({ actor: school, store })).length, 2);
  assert.equal((await listStaffAttendance({ actor: teacher, store })).length, 1);
  assert.equal((await listStaffAttendance({ actor: student, store })).length, 0);
  const other = { ...school, user_id: 'uid-other', school_id: 'other-school' };
  assert.deepEqual(await listStaffAttendance({ actor: other, store }), []);
});

test('validation: unknown staff, other school, checkout before check-in, missing scope', async () => {
  const { store, school, teacher } = await enrolled();
  await assert.rejects(checkInStaff({ actor: school, store, staff_id: 'nobody' }), (e) => e.code === 'not-found');
  const other = { ...school, user_id: 'uid-other', school_id: 'other-school' };
  await assert.rejects(checkInStaff({ actor: other, store, staff_id: teacher.user_id }), (e) => e.code === 'permission-denied');
  await assert.rejects(checkInStaff({ actor: { role: 'teacher' }, store }), (e) => e.code === 'permission-denied');
  const inn = await checkInStaff({ actor: teacher, store, now: at('2026-12-15T08:00:00Z') });
  await assert.rejects(checkOutStaff({ actor: teacher, store, attendance_id: inn.attendance_id, now: at('2026-12-15T07:00:00Z') }), (e) => e.code === 'invalid-argument');
  await assert.rejects(checkOutStaff({ actor: teacher, store, attendance_id: 'missing' }), (e) => e.code === 'not-found');
});
