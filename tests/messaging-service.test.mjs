import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { sendMessage, listMessages } from '../app/messaging-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function enrolled() {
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
  return { store, school, teacher, students, parent };
}

test('staff sends a parent message: from is the actor, school-scoped, create-only, no secrets', async () => {
  const { store, teacher, parent } = await enrolled();
  const m = await sendMessage({ actor: teacher, store, to_user_id: parent.user_id, kind: 'parent', subject: 'Trip', body: 'Hello', student_id: parent.student_id });
  assert.equal(m.from, teacher.user_id);
  assert.equal(m.to, parent.user_id);
  assert.equal(m.kind, 'parent');
  assert.equal(m.subject, 'Trip');
  assert.equal(m.read, false);
  assert.ok(m.message_id);
  assert.equal(m.school_id, undefined, 'school scope is not echoed');
  const rec = await store.getDoc('messages', m.message_id);
  assert.equal(rec.school_id, teacher.school_id);
  assert.ok(!JSON.stringify(m).includes('password'));
  const m2 = await sendMessage({ actor: teacher, store, to_user_id: parent.user_id, body: 'Again' });
  assert.notEqual(m.message_id, m2.message_id);
  assert.equal((await store.list('messages')).length, 2, 'create-only: never overwrites');
});

test('teacher kind is staff<->staff; staff cannot message a student; parent can message staff; student cannot send', async () => {
  const { store, school, teacher, students, parent } = await enrolled();
  const t = await sendMessage({ actor: teacher, store, to_user_id: school.user_id, kind: 'teacher', body: 'Staff note' });
  assert.equal(t.kind, 'teacher');
  await assert.rejects(sendMessage({ actor: teacher, store, to_user_id: students[0].user_id, kind: 'teacher', body: 'x' }), (e) => e.code === 'permission-denied');
  await assert.rejects(sendMessage({ actor: teacher, store, to_user_id: students[0].user_id, kind: 'parent', body: 'x' }), (e) => e.code === 'permission-denied');
  const p = await sendMessage({ actor: parent, store, to_user_id: teacher.user_id, kind: 'parent', body: 'Question' });
  assert.equal(p.from, parent.user_id);
  await assert.rejects(sendMessage({ actor: students[0], store, to_user_id: teacher.user_id, kind: 'parent', body: 'x' }), (e) => e.code === 'permission-denied');
});

test('validation: body, recipient, kind, self, school scope, student scope', async () => {
  const { store, teacher, students, parent } = await enrolled();
  await assert.rejects(sendMessage({ actor: teacher, store, to_user_id: parent.user_id, body: '   ' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(sendMessage({ actor: teacher, store, body: 'x' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(sendMessage({ actor: teacher, store, to_user_id: 'nobody', body: 'x' }), (e) => e.code === 'not-found');
  await assert.rejects(sendMessage({ actor: teacher, store, to_user_id: teacher.user_id, body: 'x' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(sendMessage({ actor: teacher, store, to_user_id: parent.user_id, kind: 'sms', body: 'x' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(sendMessage({ actor: teacher, store, to_user_id: parent.user_id, student_id: 'STU-9999', body: 'x' }), (e) => e.code === 'not-found');
  await assert.rejects(sendMessage({ actor: parent, store, to_user_id: teacher.user_id, student_id: students[1].student_id, body: 'x' }), (e) => e.code === 'permission-denied');
  const other = { ...teacher, user_id: 'uid-other', school_id: 'other-school' };
  await assert.rejects(sendMessage({ actor: other, store, to_user_id: parent.user_id, body: 'x' }), (e) => e.code === 'permission-denied');
  await assert.rejects(sendMessage({ actor: { role: 'teacher' }, store, to_user_id: parent.user_id, body: 'x' }), (e) => e.code === 'permission-denied');
});

test('listMessages: staff see the school; parent/student see only their own; newest first', async () => {
  const { store, school, teacher, students, parent } = await enrolled();
  await sendMessage({ actor: teacher, store, to_user_id: parent.user_id, kind: 'parent', body: 'a', student_id: 'STU-0001', now: () => new Date('2026-12-14T01:00:00Z') });
  await sendMessage({ actor: parent, store, to_user_id: teacher.user_id, kind: 'parent', body: 'b', now: () => new Date('2026-12-14T02:00:00Z') });
  await sendMessage({ actor: teacher, store, to_user_id: school.user_id, kind: 'teacher', body: 'c', now: () => new Date('2026-12-14T03:00:00Z') });
  assert.deepEqual((await listMessages({ actor: school, store })).map((m) => m.body), ['c', 'b', 'a']);
  assert.deepEqual((await listMessages({ actor: parent, store })).map((m) => m.body), ['b', 'a']);
  assert.deepEqual((await listMessages({ actor: students[0], store })).map((m) => m.body), []);
  await assert.rejects(listMessages({ actor: { role: 'teacher' }, store }), (e) => e.code === 'permission-denied');
});

test('messages never leak across schools', async () => {
  const { store, teacher, parent } = await enrolled();
  await sendMessage({ actor: teacher, store, to_user_id: parent.user_id, body: 'mine' });
  const otherSchool = { ...teacher, user_id: 'uid-x', school_id: 'other-school', account_kind: 'school' };
  assert.deepEqual(await listMessages({ actor: otherSchool, store }), []);
});
