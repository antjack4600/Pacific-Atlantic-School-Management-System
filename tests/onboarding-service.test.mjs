import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { staffTemplate, previewStaffCsv, importStaffCsv } from '../app/onboarding-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };
const rng = () => 0.42;

async function enrolled() {
  const store = createMemoryStore();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }],
  }, { store, rng, makeUid: () => nodeCrypto.randomUUID() });
  const school = await store.findUserByUsername('StardomYangon');
  const teacher = (await store.listUsers('teacher'))[0];
  const student = (await store.listUsers('student'))[0];
  return { store, school, teacher, student };
}

test('template is the staff onboarding CSV header', async () => {
  const csv = staffTemplate();
  assert.ok(csv.startsWith('teacher_id,name,subject_id,school_id,uid,email,role,status,employment,pay'));
});

test('preview validates every row without writing', async () => {
  const { store, school } = await enrolled();
  const before = (await store.list('teachers')).length;
  const out = await previewStaffCsv({ actor: school, store, csv: 'name,subject_id\r\nKo Ko,math\r\nMo Mo,english\r\n' });
  assert.equal(out.valid, 2);
  assert.equal(out.errors, 0);
  assert.equal(out.rows[0].teacher_id, 'ko-ko');
  assert.equal((await store.list('teachers')).length, before, 'dry-run writes nothing');
});

test('import creates staff accounts + teacher records + identity links with one-time credentials', async () => {
  const { store, school } = await enrolled();
  const out = await importStaffCsv({ actor: school, store, csv: 'name,subject_id\r\nKo Ko,math\r\n', rng, makeUid: () => nodeCrypto.randomUUID() });
  assert.equal(out.status, 'onboarded');
  assert.equal(out.added, 1);
  assert.equal(out.credentials.length, 1);
  assert.ok(out.credentials[0].username);
  assert.ok(out.credentials[0].password);
  const teachers = (await store.list('teachers')).filter((t) => t.school_id === school.school_id);
  assert.equal(teachers.length, 2);
  const ko = teachers.find((t) => t.teacher_id === 'ko-ko');
  assert.ok(ko.uid);
  const user = await store.getDoc('users', ko.uid);
  assert.equal(user.role, 'teacher');
  assert.equal(user.school_id, school.school_id);
  assert.ok(user.password_hash);
  assert.equal(user.password, undefined, 'one-time password is never stored');
  assert.ok((await store.list('identity_links')).length >= 4, 'one ecosystem identity per app');
});

test('duplicates, existing ids, other schools, bad roles and non-school actors are rejected with no partial write', async () => {
  const { store, school, teacher, student } = await enrolled();
  const before = (await store.list('teachers')).length;
  await assert.rejects(importStaffCsv({ actor: school, store, csv: 'name\r\nKo Ko\r\nKo Ko\r\n', rng, makeUid: () => nodeCrypto.randomUUID() }), (e) => e.code === 'invalid-argument');
  await assert.rejects(importStaffCsv({ actor: school, store, csv: 'teacher_id,name\r\nThuzar,Someone Else\r\n', rng, makeUid: () => nodeCrypto.randomUUID() }), (e) => e.code === 'invalid-argument');
  await assert.rejects(importStaffCsv({ actor: school, store, csv: 'name,school_id\r\nKo Ko,other-school\r\n', rng, makeUid: () => nodeCrypto.randomUUID() }), (e) => e.code === 'invalid-argument');
  await assert.rejects(importStaffCsv({ actor: school, store, csv: 'name,role\r\nKo Ko,student\r\n', rng, makeUid: () => nodeCrypto.randomUUID() }), (e) => e.code === 'invalid-argument');
  await assert.rejects(importStaffCsv({ actor: teacher, store, csv: 'name\r\nKo Ko\r\n', rng, makeUid: () => nodeCrypto.randomUUID() }), (e) => e.code === 'permission-denied');
  await assert.rejects(importStaffCsv({ actor: student, store, csv: 'name\r\nKo Ko\r\n', rng, makeUid: () => nodeCrypto.randomUUID() }), (e) => e.code === 'permission-denied');
  assert.equal((await store.list('teachers')).length, before, 'nothing written');
});
