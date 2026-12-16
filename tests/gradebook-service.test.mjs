import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordGrade, listGrades } from '../app/gradebook-service.mjs';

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

test('recording a grade derives letter/passed/level from the single grading authority', async () => {
  const { store, teacher } = await enrolled();
  const a = await recordGrade({ actor: teacher, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 85, term: 'Term 1' });
  assert.deepEqual({ letter: a.letter, passed: a.passed, level: a.level }, { letter: 'B', passed: true, level: 'B' });
  const b = await recordGrade({ actor: teacher, store, student_id: 'STU-0002', subject_id: 'math', score_percent: 65.04 });
  assert.deepEqual({ letter: b.letter, passed: b.passed }, { letter: 'F', passed: false });
  const stored = await store.getDoc('grades', a.grade_id);
  assert.equal(stored.score_percent, 85);
  assert.equal(stored.letter, 'B');
  assert.equal(stored.teacher_id, 'thuzar');
});

test('grades reject invalid scores and non-staff actors', async () => {
  const { store, students } = await enrolled();
  const student = students[0];
  await assert.rejects(recordGrade({ actor: student, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 80 }), (e) => e.code === 'permission-denied');
  await assert.rejects(recordGrade({ actor: { role: 'teacher', school_id: 'stardom-yangon' }, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 101 }), (e) => e.code === 'invalid-argument');
  await assert.rejects(recordGrade({ actor: { role: 'teacher', school_id: 'stardom-yangon' }, store, student_id: 'STU-0001', subject_id: 'math', score_percent: -1 }), (e) => e.code === 'invalid-argument');
});

test('students see only their own grades; staff see the school', async () => {
  const { store, school, teacher, students } = await enrolled();
  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 90 });
  await recordGrade({ actor: school, store, student_id: 'STU-0002', subject_id: 'math', score_percent: 70 });
  const all = await listGrades({ actor: teacher, store });
  assert.equal(all.length, 2);
  const student = { ...students[0], student_id: students[0].student_id };
  const own = await listGrades({ actor: student, store });
  assert.equal(own.length, 1);
  assert.equal(own[0].student_id, student.student_id);
  assert.ok(!JSON.stringify(all).includes('password'));
});
