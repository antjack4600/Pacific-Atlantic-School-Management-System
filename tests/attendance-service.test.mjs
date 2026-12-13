import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordAttendance, listAttendance } from '../app/attendance-service.mjs';
import { isValidAttendance } from '../sms/sms-types.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function enrolled() {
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
  return { store, school, teacher, students };
}

test('teacher marks attendance for a student on the class roster', async () => {
  const { store, teacher, students } = await enrolled();
  const out = await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: students[0].student_id, status: 'present', date: '2026-12-13' });
  assert.equal(out.status, 'created');
  const rec = await store.getDoc('attendance', out.attendance_id);
  assert.equal(rec.student_id, students[0].student_id);
  assert.equal(rec.class_id, 'grade-1-kangaroo');
  assert.equal(rec.status, 'present');
  assert.equal(rec.teacher_id, 'thuzar');
  assert.equal(rec.recorded_by, teacher.user_id);
  assert.equal(isValidAttendance(rec), true);
});

test('attendance rejects bad status, off-roster students, other schools and student actors', async () => {
  const { store, teacher, students } = await enrolled();
  await assert.rejects(recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: students[0].student_id, status: 'late', date: '2026-12-13' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: 'STU-9999', status: 'present', date: '2026-12-13' }), (e) => e.code === 'invalid-argument');
  const other = { ...teacher, user_id: 'uid-other', school_id: 'other-school', role: 'teacher' };
  await assert.rejects(recordAttendance({ actor: other, store, class_id: 'grade-1-kangaroo', student_id: students[0].student_id, status: 'present', date: '2026-12-13' }), (e) => e.code === 'permission-denied');
  await assert.rejects(recordAttendance({ actor: students[0], store, class_id: 'grade-1-kangaroo', student_id: students[0].student_id, status: 'present', date: '2026-12-13' }), (e) => e.code === 'permission-denied');
});

test('re-marking the same day is a duplicate or conflict, never an overwrite', async () => {
  const { store, teacher, students } = await enrolled();
  const base = { actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: students[0].student_id, date: '2026-12-13' };
  assert.equal((await recordAttendance({ ...base, status: 'present' })).status, 'created');
  assert.equal((await recordAttendance({ ...base, status: 'present' })).status, 'duplicate');
  assert.equal((await recordAttendance({ ...base, status: 'absent' })).status, 'conflict');
  const rows = await store.list('attendance');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'present');
});

test('students see only their own attendance; staff see the school', async () => {
  const { store, teacher, students } = await enrolled();
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: students[0].student_id, status: 'present', date: '2026-12-13' });
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: students[1].student_id, status: 'absent', date: '2026-12-13' });
  assert.equal((await listAttendance({ actor: teacher, store })).length, 2);
  const own = await listAttendance({ actor: students[0], store });
  assert.equal(own.length, 1);
  assert.equal(own[0].student_id, students[0].student_id);
  assert.equal((await listAttendance({ actor: teacher, store, date: '2026-12-13' })).length, 2);
  assert.equal((await listAttendance({ actor: teacher, store, date: '2026-12-14' })).length, 0);
});
