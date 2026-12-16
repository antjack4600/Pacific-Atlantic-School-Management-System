import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordPayroll, listPayroll } from '../app/payroll-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function enrolled() {
  const store = createMemoryStore();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }],
    parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: seq() });
  const school = await store.findUserByUsername('StardomYangon');
  const teacher = (await store.listUsers('teacher'))[0];
  const student = (await store.listUsers('student'))[0];
  const parent = (await store.listUsers('parent'))[0];
  return { store, school, teacher, student, parent };
}

test('school account records salary pay: gross/net, school-scoped, honest flags, no secrets', async () => {
  const { store, school, teacher } = await enrolled();
  const out = await recordPayroll({
    actor: school, store, staff_id: teacher.user_id, pay_type: 'salary', base_amount: 1000,
    period_label: 'Term 1', allowances: [{ label: 'housing', amount: 100 }], deductions: [{ label: 'loan', amount: 50 }],
  });
  assert.equal(out.gross_pay, 1100);
  assert.equal(out.net_pay, 1050);
  assert.equal(out.approval_status, 'pending');
  const rec = await store.getDoc('payroll', out.payroll_id);
  assert.equal(rec.school_id, school.school_id);
  assert.equal(rec.created_by, school.user_id);
  assert.equal(rec.disbursement, 'not_processed');
  assert.equal(rec.tax_withholding, 'not_calculated');
  assert.ok(!JSON.stringify(out).includes('password'));
});

test('hourly pay uses hours; teachers cannot record; teacher sees only own; student/parent see none', async () => {
  const { store, school, teacher, student, parent } = await enrolled();
  const t = await recordPayroll({ actor: school, store, staff_id: teacher.user_id, pay_type: 'hourly', base_amount: 20, hours: 10 });
  assert.equal(t.gross_pay, 200);
  await assert.rejects(recordPayroll({ actor: teacher, store, staff_id: teacher.user_id, base_amount: 10 }), (e) => e.code === 'permission-denied');
  assert.equal((await listPayroll({ actor: school, store })).length, 1);
  assert.equal((await listPayroll({ actor: teacher, store })).length, 1);
  assert.equal((await listPayroll({ actor: student, store })).length, 0);
  assert.equal((await listPayroll({ actor: parent, store })).length, 0);
});

test('validation: unknown staff, negative base, deductions over gross, missing scope, no cross-school', async () => {
  const { store, school, teacher } = await enrolled();
  await assert.rejects(recordPayroll({ actor: school, store, staff_id: 'nobody', base_amount: 10 }), (e) => e.code === 'not-found');
  await assert.rejects(recordPayroll({ actor: school, store, staff_id: teacher.user_id, base_amount: -5 }), (e) => e.code === 'invalid-argument');
  await assert.rejects(recordPayroll({ actor: school, store, staff_id: teacher.user_id, base_amount: 10, deductions: [{ label: 'x', amount: 20 }] }), (e) => e.code === 'invalid-argument');
  await assert.rejects(recordPayroll({ actor: { role: 'teacher' }, store, staff_id: teacher.user_id, base_amount: 10 }), (e) => e.code === 'permission-denied');
  const other = { ...teacher, user_id: 'uid-other', school_id: 'other-school', role: 'admin', account_kind: 'school' };
  await assert.rejects(recordPayroll({ actor: other, store, staff_id: teacher.user_id, base_amount: 10 }), (e) => e.code === 'permission-denied');
  assert.deepEqual(await listPayroll({ actor: other, store }), []);
});
