import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { enrollSchool, createMemoryStore, EnrollmentError } from '../app/school-enrollment-service.mjs';
import { configureCrypto, verifyPassword } from '../app/school-accounts.mjs';

configureCrypto(nodeCrypto);

const seq = () => { let n = 0; return () => `uid-${++n}`; };

const payload = () => ({
  request_type: 'school_enrollment',
  method: 'spreadsheets',
  school: { name: 'Stardom', city: 'Yangon' },
  account: { password: 'GoodPassw0rd!' },
  teachers: [{ name: 'Thuzar', subject_hint: 'Math' }, { name: 'Alice', subject_hint: 'Chinese' }],
  classes: [
    { name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' },
    { name: 'KG Panda', grade_level: 'KG', homeroom_teacher: '' },
  ],
  students: [
    { name: 'Aung Min', class_id: 'grade-1-kangaroo' },
    { name: 'Thiri Win', class_id: 'grade-1-kangaroo' },
    { name: 'Amara Nyein Myat', class_id: 'kg-panda' },
  ],
});

test('enrolls a school: account, people, classes, students and one-time credentials', async () => {
  const store = createMemoryStore();
  const out = await enrollSchool(payload(), { store, rng: () => 0.42, makeUid: seq() });
  assert.equal(out.status, 'enrolled');
  assert.equal(out.school_id, 'stardom-yangon');
  assert.equal(out.school_username, 'StardomYangon');
  assert.deepEqual(out.counts, { teachers: 2, classes: 2, students: 3 });

  const schoolUser = await store.findUserByUsername('StardomYangon');
  assert.equal(schoolUser.account_kind, 'school');
  assert.equal(schoolUser.role, 'admin');
  assert.equal(schoolUser.school_id, 'stardom-yangon');
  assert.equal(verifyPassword(schoolUser, 'GoodPassw0rd!'), true);
  assert.ok(!JSON.stringify(schoolUser).includes('GoodPassw0rd!'), 'plain school password never stored');

  const teachers = await store.listUsers('teacher');
  const students = await store.listUsers('student');
  assert.equal(teachers.length, 2);
  assert.equal(students.length, 3);
  for (const u of [...teachers, ...students]) {
    assert.equal(u.linked_school_account, schoolUser.user_id);
    assert.equal(u.school_id, 'stardom-yangon');
    assert.equal(u.must_change_password, true);
    assert.ok(!('password' in u), 'plain person password never stored');
  }

  assert.equal(out.credentials.length, 5, 'one credential per created person account');
  const cred = out.credentials.find((c) => c.kind === 'student');
  const acc = await store.findUserByUsername(cred.username);
  assert.equal(verifyPassword(acc, cred.password), true, 'returned credential verifies');

  const g1 = await store.getDoc('classes', 'grade-1-kangaroo');
  assert.deepEqual(g1.student_ids.sort(), out.records.students.filter((s) => s.class_id === 'grade-1-kangaroo').map((s) => s.student_id).sort());
  assert.equal(g1.teacher_id, 'thuzar');
  assert.equal((await store.getDoc('classes', 'kg-panda')).teacher_id, '');

  const first = out.records.students[0];
  assert.equal((await store.getDoc('students', first.student_id)).class_id, 'grade-1-kangaroo');
  assert.equal((await store.getDoc('students', first.student_id)).school_id, 'stardom-yangon');
});

test('rejects a duplicate school without overwriting', async () => {
  const store = createMemoryStore();
  await enrollSchool(payload(), { store, rng: () => 0.42, makeUid: seq() });
  const before = await store.findUserByUsername('StardomYangon');
  const again = enrollSchool(payload(), { store, rng: () => 0.5, makeUid: seq() });
  await assert.rejects(again, (e) => e instanceof EnrollmentError && e.code === 'conflict');
  const after = await store.findUserByUsername('StardomYangon');
  assert.deepEqual(after, before, 'existing school account untouched');
});

test('rejects missing school name/city/password and weak passwords', async () => {
  const store = createMemoryStore();
  for (const bad of [
    { ...payload(), school: { name: '', city: 'Yangon' } },
    { ...payload(), school: { name: 'Stardom', city: '' } },
    { ...payload(), account: {} },
    { ...payload(), account: { password: 'short' } },
    { ...payload(), account: { password: 'alllowercase123' } },
  ]) {
    await assert.rejects(enrollSchool(bad, { store }), (e) => e instanceof EnrollmentError && e.code === 'invalid-argument');
  }
});

test('rejects a student assigned to a class that does not exist', async () => {
  const store = createMemoryStore();
  const bad = payload();
  bad.students[0].class_id = 'no-such-class';
  await assert.rejects(enrollSchool(bad, { store }), (e) => e instanceof EnrollmentError && e.code === 'invalid-argument');
});

test('two people with the same first name enrolled the same day get distinct usernames', async () => {
  const store = createMemoryStore();
  const out = await enrollSchool({
    ...payload(),
    teachers: [{ name: 'Anthony', subject_hint: 'Math' }],
    students: [{ name: 'Anthony', class_id: 'grade-1-kangaroo' }, { name: 'Anthony', class_id: 'kg-panda' }],
  }, { store, rng: () => 0.5, makeUid: seq() });
  const names = out.credentials.map((c) => c.username);
  assert.equal(new Set(names).size, names.length);
});

test('a failing write rolls back: nothing is reported enrolled', async () => {
  const base = createMemoryStore();
  const store = {
    runTransaction: (fn) => base.runTransaction(async (tx) => {
      const wrapped = {
        get: (c, id) => tx.get(c, id),
        list: (c) => tx.list(c),
        put: async (c, id, d) => {
          if (c === 'students') throw new Error('disk full');
          return tx.put(c, id, d);
        },
      };
      return fn(wrapped);
    }),
    getDoc: (c, id) => base.getDoc(c, id),
    findUserByUsername: (u) => base.findUserByUsername(u),
    listUsers: (r) => base.listUsers(r),
  };
  await assert.rejects(enrollSchool(payload(), { store, rng: () => 0.42, makeUid: seq() }), /disk full/);
  assert.equal(await store.findUserByUsername('StardomYangon'), null, 'no partial school account after rollback');
  assert.equal((await store.listUsers('teacher')).length, 0);
});

test('parents enroll linked to their student', async () => {
  const store = createMemoryStore();
  const out = await enrollSchool({ ...payload(), parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }] }, { store, rng: () => 0.42, makeUid: seq() });
  assert.equal(out.records.parents.length, 1);
  const parentUser = (await store.listUsers('parent'))[0];
  assert.equal(parentUser.student_id, 'STU-0001');
  assert.equal(parentUser.linked_school_account, out.school_user_id);
  assert.equal(parentUser.school_id, 'stardom-yangon');
  const rec = await store.getDoc('parents', 'daw-hla');
  assert.equal(rec.student_id, 'STU-0001');
  assert.equal(rec.uid, parentUser.user_id);
});

test('a parent for an unknown student is rejected', async () => {
  const bad = { ...payload(), parents: [{ name: 'X', student_id: 'STU-9999' }] };
  await assert.rejects(enrollSchool(bad, { store: createMemoryStore() }), (e) => e.code === 'invalid-argument');
});

test('a second school gets fresh student ids (no reuse) and parent links follow the final id', async () => {
  const store = createMemoryStore();
  const nextUid = seq();
  const first = await enrollSchool(payload(), { store, rng: () => 0.42, makeUid: nextUid });
  const second = await enrollSchool({
    ...payload(), school: { name: 'Other', city: 'Yangon' },
    parents: [{ name: 'P One', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: nextUid });
  const ids = [...first.records.students, ...second.records.students].map((s) => s.student_id);
  assert.equal(new Set(ids).size, ids.length, 'student ids unique across schools');
  assert.equal(first.records.students[0].student_id, 'STU-0001');
  assert.notEqual(second.records.students[0].student_id, 'STU-0001');
  assert.equal(second.records.parents[0].student_id, second.records.students[0].student_id);
});

test('enrollment stores the school contact email and rejects an invalid one', async () => {
  const store = createMemoryStore();
  const base = {
    school: { name: 'Stardom', city: 'Yangon' },
    account: { password: 'GoodPassw0rd!', email: 'Principal@Stardom.edu.mm' },
    teachers: [], classes: [], students: [],
  };
  const out = await enrollSchool(base, { store, rng: () => 0.42, makeUid: () => 'uid-1' });
  assert.equal(out.records.school.email, 'principal@stardom.edu.mm');
  const schoolUser = await store.findUserByUsername(out.school_username);
  assert.equal(schoolUser.email, 'principal@stardom.edu.mm');
  const schoolDoc = await store.getDoc('schools', out.school_id);
  assert.equal(schoolDoc.email, 'principal@stardom.edu.mm');

  const store2 = createMemoryStore();
  await assert.rejects(
    enrollSchool({ ...base, account: { password: 'GoodPassw0rd!', email: 'not-an-email' } }, { store: store2, rng: () => 0.42, makeUid: () => 'uid-2' }),
    /valid school email/);
});
