import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordGrade } from '../app/gradebook-service.mjs';
import { recordAttendance } from '../app/attendance-service.mjs';
import { getAnalytics } from '../app/analytics-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function seeded() {
  const store = createMemoryStore();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }, { name: 'Thiri Win', class_id: 'grade-1-kangaroo' }],
    parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: seq() });
  const school = await store.findUserByUsername('StardomYangon');
  const teacher = (await store.listUsers('teacher'))[0];
  const students = await store.listUsers('student');
  const parent = (await store.listUsers('parent'))[0];
  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 90, term: 'Term 1' });
  await recordGrade({ actor: school, store, student_id: 'STU-0002', subject_id: 'math', score_percent: 60, term: 'Term 1' });
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: 'STU-0001', status: 'present', date: '2026-12-15' });
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: 'STU-0002', status: 'absent', date: '2026-12-15' });
  return { store, school, teacher, students, parent };
}

test('staff analytics: school average, pass rate, class and student breakdowns, attendance', async () => {
  const { store, school, teacher } = await seeded();
  const out = await getAnalytics({ actor: teacher, store });
  assert.equal(out.role, 'teacher');
  assert.equal(out.school.average, 75);
  assert.equal(out.school.passRate, 50);
  assert.equal(out.classes.length, 1);
  assert.equal(out.classes[0].class_id, 'grade-1-kangaroo');
  assert.equal(out.classes[0].average, 75);
  assert.equal(out.students.length, 2);
  assert.equal(out.students[0].student_id, 'STU-0001');
  assert.equal(out.students[0].average, 90);
  assert.equal(out.attendance.present, 1);
  assert.equal(out.attendance.absent, 1);
  const admin = await getAnalytics({ actor: school, store });
  assert.equal(admin.role, 'school');
});

test('student analytics: own average + percentile + class/school comparison, never other students', async () => {
  const { store, students } = await seeded();
  const out = await getAnalytics({ actor: students[0], store });
  assert.equal(out.role, 'student');
  assert.equal(out.me.student_id, 'STU-0001');
  assert.equal(out.me.average, 90);
  assert.equal(out.me.percentile, 100);
  assert.equal(out.me.classAverage, 75);
  assert.equal(out.me.schoolAverage, 75);
  assert.equal(out.me.terms.length, 1);
  assert.equal(out.me.terms[0].term, 'Term 1');
  assert.equal(out.me.terms[0].student, 90);
  assert.equal(out.me.terms[0].classAverage, 75);
  assert.ok(!JSON.stringify(out).includes('STU-0002'), 'no other student leaks');
  assert.equal(out.students, undefined);
  assert.equal(out.classes, undefined);
});

test('parent analytics is the linked child; other schools see nothing; no scope is rejected', async () => {
  const { store, parent, teacher } = await seeded();
  const out = await getAnalytics({ actor: parent, store });
  assert.equal(out.role, 'parent');
  assert.equal(out.me.student_id, 'STU-0001');
  const other = { ...teacher, user_id: 'uid-x', school_id: 'other-school', account_kind: 'school' };
  const empty = await getAnalytics({ actor: other, store });
  assert.equal(empty.school.average, null);
  assert.equal(empty.students.length, 0);
  await assert.rejects(getAnalytics({ actor: { role: 'teacher' }, store }), (e) => e.code === 'permission-denied');
});
