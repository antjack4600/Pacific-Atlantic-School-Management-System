import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { importGradesCsv } from '../app/import-service.mjs';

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
  const students = await store.listUsers('student');
  return { store, school, students };
}

test('staff imports a grades CSV through the single authority', async () => {
  const { store, school } = await enrolled();
  const csv = 'student_id,subject_id,score_percent,term\r\nSTU-0001,math,80,Term 1\r\nSTU-0002,math,95,Term 1\r\n';
  const out = await importGradesCsv({ actor: school, store, csv });
  assert.equal(out.status, 'imported');
  assert.equal(out.imported, 2);
  const grades = await store.list('grades');
  assert.equal(grades.length, 2);
  assert.deepEqual(grades.map((g) => g.letter).sort(), ['A', 'B']);
  assert.ok(grades.every((g) => g.graded_by === school.user_id), 'written by the signed-in staff actor');
});

test('one invalid row rejects the whole import and nothing is written', async () => {
  const { store, school } = await enrolled();
  await assert.rejects(importGradesCsv({ actor: school, store, csv: 'student_id,subject_id,score_percent\nSTU-0001,math,80\nSTU-0001,math,200\n' }), (e) => e.code === 'invalid-argument');
  assert.equal((await store.list('grades')).length, 0);
  await assert.rejects(importGradesCsv({ actor: school, store, csv: 'student_id,subject_id,score_percent\nSTU-9999,math,80\n' }), (e) => e.code === 'invalid-argument');
  assert.equal((await store.list('grades')).length, 0);
});

test('students cannot import; missing csv and missing scope are rejected', async () => {
  const { store, school, students } = await enrolled();
  const csv = 'student_id,subject_id,score_percent\nSTU-0001,math,80\n';
  await assert.rejects(importGradesCsv({ actor: students[0], store, csv }), (e) => e.code === 'permission-denied');
  await assert.rejects(importGradesCsv({ actor: school, store, csv: '' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(importGradesCsv({ actor: { role: 'teacher' }, store, csv }), (e) => e.code === 'permission-denied');
});
