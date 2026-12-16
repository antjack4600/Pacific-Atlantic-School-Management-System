import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { addStudent, removeStudent, addClass } from '../app/roster-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function enrolled() {
  const store = createMemoryStore();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }],
  }, { store, rng: () => 0.42, makeUid: seq() });
  const school = await store.findUserByUsername('StardomYangon');
  return { store, school };
}

test('school account adds a student to a class roster', async () => {
  const { store, school } = await enrolled();
  const out = await addStudent({ actor: school, store, name: 'Thiri Win', class_id: 'grade-1-kangaroo', grade_level: 'Grade 1', now: () => '2026-12-13T00:00:00Z' });
  assert.equal(out.status, 'created');
  assert.notEqual(out.student_id, 'STU-0001', 'never reuses an existing student id');
  const cls = await store.getDoc('classes', 'grade-1-kangaroo');
  assert.ok(cls.student_ids.includes(out.student_id));
  const rec = await store.getDoc('students', out.student_id);
  assert.equal(rec.school_id, 'stardom-yangon');
  assert.equal(rec.class_id, 'grade-1-kangaroo');
});

test('only a school account may change the roster', async () => {
  const { store } = await enrolled();
  const teacher = (await store.listUsers('teacher'))[0];
  await assert.rejects(addStudent({ actor: teacher, store, name: 'X', class_id: 'grade-1-kangaroo' }), (e) => e.code === 'permission-denied');
});

test('removing a student also removes them from the class roster', async () => {
  const { store, school } = await enrolled();
  const added = await addStudent({ actor: school, store, name: 'Thiri Win', class_id: 'grade-1-kangaroo' });
  const out = await removeStudent({ actor: school, store, student_id: added.student_id });
  assert.equal(out.status, 'removed');
  assert.equal(await store.getDoc('students', added.student_id), null);
  const cls = await store.getDoc('classes', 'grade-1-kangaroo');
  assert.ok(!cls.student_ids.includes(added.student_id));
});

test('cannot touch another school roster', async () => {
  const { store, school } = await enrolled();
  const other = { ...school, user_id: 'uid-other', school_id: 'other-school', username: 'OtherYangon' };
  await assert.rejects(addStudent({ actor: other, store, name: 'X', class_id: 'grade-1-kangaroo' }), (e) => e.code === 'permission-denied');
  const target = (await store.list('students'))[0];
  await assert.rejects(removeStudent({ actor: other, store, student_id: target.student_id }), (e) => e.code === 'permission-denied');
});

test('school account adds a class with a unique id', async () => {
  const { store, school } = await enrolled();
  const out = await addClass({ actor: school, store, name: 'KG Panda', grade_level: 'KG', homeroom_teacher: 'Thuzar' });
  assert.equal(out.status, 'created');
  const cls = await store.getDoc('classes', out.class_id);
  assert.equal(cls.school_id, 'stardom-yangon');
  assert.equal(cls.teacher_id, 'thuzar');
  const again = await addClass({ actor: school, store, name: 'KG Panda', grade_level: 'KG' });
  assert.notEqual(again.class_id, out.class_id, 'duplicate class names get a unique id');
});
