import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordFinanceEntry, listFinanceEntries } from '../app/finance-service.mjs';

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

test('staff records a charge and a payment; balance is computed; school-scoped; no secrets', async () => {
  const { store, school, students } = await enrolled();
  const c = await recordFinanceEntry({ actor: school, store, student_id: students[0].student_id, amount: 100, type: 'charge', category: 'tuition' });
  const p = await recordFinanceEntry({ actor: school, store, student_id: students[0].student_id, amount: 40, type: 'payment' });
  assert.equal(c.amount, 100);
  assert.equal(p.type, 'payment');
  const rec = await store.getDoc('finance', c.record_id);
  assert.equal(rec.school_id, school.school_id);
  assert.equal(rec.created_by, school.user_id);
  const out = await listFinanceEntries({ actor: school, store });
  assert.equal(out.entries.length, 2);
  assert.equal(out.totals.balance, 60);
  assert.deepEqual(out.balances, [{ student_id: students[0].student_id, balance: 60 }]);
  assert.ok(!JSON.stringify(out).includes('password'));
});

test('students and parents cannot record; they list only their own entries', async () => {
  const { store, school, teacher, students, parent } = await enrolled();
  await recordFinanceEntry({ actor: school, store, student_id: students[0].student_id, amount: 50, type: 'charge' });
  await recordFinanceEntry({ actor: school, store, student_id: students[1].student_id, amount: 70, type: 'charge' });
  await assert.rejects(recordFinanceEntry({ actor: students[0], store, student_id: students[0].student_id, amount: 1 }), (e) => e.code === 'permission-denied');
  await assert.rejects(recordFinanceEntry({ actor: parent, store, student_id: students[0].student_id, amount: 1 }), (e) => e.code === 'permission-denied');
  const mine = await listFinanceEntries({ actor: students[0], store });
  assert.equal(mine.entries.length, 1);
  assert.equal(mine.totals.balance, 50);
  assert.equal((await listFinanceEntries({ actor: parent, store })).entries.length, 1);
  assert.equal((await listFinanceEntries({ actor: teacher, store })).entries.length, 2);
});

test('validation: unknown student, bad amount/type, missing scope, no cross-school list', async () => {
  const { store, school, teacher, students } = await enrolled();
  await assert.rejects(recordFinanceEntry({ actor: school, store, student_id: 'STU-9999', amount: 5 }), (e) => e.code === 'not-found');
  await assert.rejects(recordFinanceEntry({ actor: school, store, student_id: students[0].student_id, amount: Number.NaN }), (e) => e.code === 'invalid-argument');
  await assert.rejects(recordFinanceEntry({ actor: school, store, student_id: students[0].student_id, amount: 5, type: 'gift' }), (e) => e.code === 'invalid-argument');
  await assert.rejects(recordFinanceEntry({ actor: { role: 'teacher' }, store, student_id: students[0].student_id, amount: 5 }), (e) => e.code === 'permission-denied');
  const other = { ...teacher, user_id: 'uid-other', school_id: 'other-school' };
  await assert.rejects(recordFinanceEntry({ actor: other, store, student_id: students[0].student_id, amount: 5 }), (e) => e.code === 'permission-denied');
  assert.deepEqual((await listFinanceEntries({ actor: other, store })).entries, []);
});
