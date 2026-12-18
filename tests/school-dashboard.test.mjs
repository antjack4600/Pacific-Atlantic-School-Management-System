import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore } from '../app/school-enrollment-service.mjs';
import { enrollSchool } from '../app/school-enrollment-service.mjs';
import { getSchoolSummary, changeAccountCredentials, changeOwnPassword, requestAccountDeletion } from '../app/school-dashboard.mjs';
import { configureCrypto, verifyPassword } from '../app/school-accounts.mjs';

configureCrypto(nodeCrypto);

const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function enrolled() {
  const store = createMemoryStore();
  const out = await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' },
    account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }, { name: 'Thiri Win', class_id: 'grade-1-kangaroo' }],
    parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: seq() });
  const schoolUser = await store.findUserByUsername('StardomYangon');
  return { store, out, schoolUser };
}

test('school account sees the whole school summary', async () => {
  const { store, schoolUser } = await enrolled();
  const summary = await getSchoolSummary(store, { actor: schoolUser });
  assert.equal(summary.school_id, 'stardom-yangon');
  assert.deepEqual(summary.counts, { teachers: 1, classes: 1, students: 2 });
  assert.equal(summary.students.length, 2);
  assert.equal(summary.classes[0].student_count, 2);
  assert.ok(summary.teachers[0].username);
  assert.ok(!JSON.stringify(summary).includes('password'));
});

test('student actor sees only their own record', async () => {
  const { store, schoolUser } = await enrolled();
  const students = await store.listUsers('student');
  const me = students[0];
  const summary = await getSchoolSummary(store, { actor: { ...me, school_id: schoolUser.school_id } });
  assert.equal(summary.students.length, 1);
  assert.equal(summary.students[0].user_id, me.user_id);
  assert.deepEqual(summary.counts, { teachers: 0, classes: 0, students: 1 });
});

test('staff summary lists parents as message recipients; student view does not', async () => {
  const { store, schoolUser } = await enrolled();
  const summary = await getSchoolSummary(store, { actor: schoolUser });
  assert.equal(summary.parents.length, 1);
  assert.equal(summary.parents[0].name, 'Daw Hla');
  assert.equal(summary.parents[0].student_id, 'STU-0001');
  assert.ok(summary.parents[0].user_id);
  assert.ok(summary.parents[0].username);
  assert.ok(!JSON.stringify(summary.parents).includes('password'));
  const student = (await store.listUsers('student'))[0];
  const own = await getSchoolSummary(store, { actor: { ...student, school_id: schoolUser.school_id } });
  assert.equal(own.parents, undefined);
});

test('school account can change its own username and password', async () => {
  const { store, schoolUser } = await enrolled();
  const calls = [];
  const auth = { updateUser: async (uid, patch) => { calls.push({ uid, patch }); } };
  const out = await changeAccountCredentials({
    actor: schoolUser, store, auth, target_user_id: schoolUser.user_id,
    new_username: 'StardomYangon2', new_password: 'NewGoodPassw0rd!',
  });
  assert.equal(out.status, 'updated');
  assert.equal(out.username, 'StardomYangon2');
  const updated = await store.getDoc('users', schoolUser.user_id);
  assert.equal(updated.username, 'StardomYangon2');
  assert.equal(verifyPassword(updated, 'NewGoodPassw0rd!'), true);
  assert.equal(await store.findUserByUsername('StardomYangon'), null, 'old username freed');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].patch.email, 'stardomyangon2@schools.pasms.local');
});

test('school account can change a linked person credential; other schools cannot', async () => {
  const { store, schoolUser } = await enrolled();
  const teacher = (await store.listUsers('teacher'))[0];
  const auth = { updateUser: async () => {} };
  const out = await changeAccountCredentials({ actor: schoolUser, store, auth, target_user_id: teacher.user_id, new_username: 'ThuzarMath', new_password: 'AnotherPassw0rd!' });
  assert.equal(out.status, 'updated');
  const otherSchool = { ...schoolUser, user_id: 'uid-other', school_id: 'other-school', username: 'OtherYangon' };
  await assert.rejects(changeAccountCredentials({ actor: otherSchool, store, auth, target_user_id: teacher.user_id, new_username: 'Hijack1', new_password: 'AnotherPassw0rd!' }), (e) => e.code === 'permission-denied');
});

test('a failed Auth update reverts the stored credential change (no divergence)', async () => {
  const { store, schoolUser } = await enrolled();
  const teacher = (await store.listUsers('teacher'))[0];
  const before = await store.getDoc('users', teacher.user_id);
  const auth = { updateUser: async () => { throw new Error('auth down'); } };
  await assert.rejects(changeAccountCredentials({ actor: schoolUser, store, auth, target_user_id: teacher.user_id, new_username: 'ThuzarMath', new_password: 'AnotherPassw0rd!' }), (e) => e.code === 'conflict');
  const after = await store.getDoc('users', teacher.user_id);
  assert.equal(after.username, before.username);
  assert.equal(after.password_hash, before.password_hash);
  assert.equal(after.password_salt, before.password_salt);
});

test('a signed-in account changes its own password; wrong current and weak new are rejected', async () => {
  const { store, schoolUser } = await enrolled();
  const calls = [];
  const auth = { updateUser: async (uid, patch) => { calls.push({ uid, patch }); } };
  await assert.rejects(changeOwnPassword({ actor: schoolUser, store, auth, current_password: 'WrongPassw0rd!', new_password: 'NewGoodPassw0rd!' }), (e) => e.code === 'permission-denied');
  await assert.rejects(changeOwnPassword({ actor: schoolUser, store, auth, current_password: 'GoodPassw0rd!', new_password: 'short' }), (e) => e.code === 'invalid-argument');
  const out = await changeOwnPassword({ actor: schoolUser, store, auth, current_password: 'GoodPassw0rd!', new_password: 'NewGoodPassw0rd!' });
  assert.equal(out.status, 'updated');
  const updated = await store.getDoc('users', schoolUser.user_id);
  assert.equal(verifyPassword(updated, 'NewGoodPassw0rd!'), true);
  assert.equal(updated.must_change_password, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].patch.password, 'NewGoodPassw0rd!');
});

test('credential changes reject non-school actors, taken usernames and weak passwords', async () => {
  const { store, schoolUser } = await enrolled();
  const teacher = (await store.listUsers('teacher'))[0];
  const auth = { updateUser: async () => {} };
  await assert.rejects(changeAccountCredentials({ actor: teacher, store, auth, target_user_id: teacher.user_id, new_username: 'X1', new_password: 'AnotherPassw0rd!' }), (e) => e.code === 'permission-denied');
  await assert.rejects(changeAccountCredentials({ actor: schoolUser, store, auth, target_user_id: teacher.user_id, new_username: schoolUser.username, new_password: 'AnotherPassw0rd!' }), (e) => e.code === 'conflict');
  await assert.rejects(changeAccountCredentials({ actor: schoolUser, store, auth, target_user_id: teacher.user_id, new_username: 'OkName1', new_password: 'short' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(changeAccountCredentials({ actor: schoolUser, store, auth, target_user_id: 'uid-missing', new_username: 'OkName1', new_password: 'AnotherPassw0rd!' }), (e) => e.code === 'not-found');
});

test('account deletion request is recorded once (school admin only)', async () => {
  const { store, schoolUser } = await enrolled();
  const first = await requestAccountDeletion(store, { actor: schoolUser, now: () => new Date('2026-12-18T10:00:00Z') });
  assert.equal(first.status, 'deletion-requested');
  assert.equal(first.requested_at, '2026-12-18T10:00:00.000Z');
  const schoolDoc = await store.getDoc('schools', 'stardom-yangon');
  assert.equal(schoolDoc.deletion_requested_at, '2026-12-18T10:00:00.000Z');
  const again = await requestAccountDeletion(store, { actor: schoolUser, now: () => new Date('2026-12-19T10:00:00Z') });
  assert.equal(again.requested_at, '2026-12-18T10:00:00.000Z', 'idempotent');
  const student = (await store.listUsers('student'))[0];
  await assert.rejects(requestAccountDeletion(store, { actor: student }), /permission-denied/);
  await assert.rejects(requestAccountDeletion(store, { actor: { school_id: 'ghost', role: 'admin' } }), /not found/);
});
