// Parent-role + linked-child enforcement across every parent-reachable flow.
// Fixture: one school, two children, one parent linked to STU-0001, plus a
// second school. Every flow must keep the parent inside their linked child.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordGrade, listGrades } from '../app/gradebook-service.mjs';
import { recordAttendance, listAttendance } from '../app/attendance-service.mjs';
import { recordFinanceEntry, listFinanceEntries } from '../app/finance-service.mjs';
import { sendMessage, listMessages } from '../app/messaging-service.mjs';
import { getAnalytics } from '../app/analytics-service.mjs';
import { getReportCard } from '../app/report-card-service.mjs';
import { getSchoolSummary } from '../app/school-dashboard.mjs';
import { getPortal } from '../app/portal-service.mjs';
import { createGradeStore } from '../sms/sms-store.mjs';
import { createSmsApi } from '../sms/sms-api.mjs';
import { createFakeFirestore } from './helpers/fake-firestore.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function seeded() {
  const store = createMemoryStore();
  const nextUid = seq();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }, { name: 'Thiri Win', class_id: 'grade-1-kangaroo' }],
    parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: nextUid });
  // a second school to prove cross-school reads stay impossible
  await enrollSchool({
    school: { name: 'Mandalay Star', city: 'Mandalay' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Ko Ko', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Tiger', grade_level: 'Grade 1', homeroom_teacher: 'Ko Ko' }],
    students: [{ name: 'Mya Mya', class_id: 'grade-1-tiger' }],
  }, { store, rng: () => 0.77, makeUid: nextUid });

  const school = await store.findUserByUsername('StardomYangon');
  const teacher = (await store.listUsers('teacher')).find((u) => u.school_id === school.school_id);
  const parent = (await store.listUsers('parent'))[0];

  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 90 });
  await recordGrade({ actor: school, store, student_id: 'STU-0002', subject_id: 'math', score_percent: 55 });
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: 'STU-0001', status: 'present', date: '2026-12-16' });
  await recordAttendance({ actor: teacher, store, class_id: 'grade-1-kangaroo', student_id: 'STU-0002', status: 'absent', date: '2026-12-16' });
  await recordFinanceEntry({ actor: school, store, student_id: 'STU-0001', type: 'charge', amount: 100, account_tag: 'tuition' });
  await recordFinanceEntry({ actor: school, store, student_id: 'STU-0002', type: 'charge', amount: 250, account_tag: 'tuition' });
  return { store, school, teacher, parent };
}

test('parent actor is linked to exactly one child (server records)', async () => {
  const { parent } = await seeded();
  assert.equal(parent.role, 'parent');
  assert.equal(parent.student_id, 'STU-0001');
});

test('grades: parent sees only their linked child', async () => {
  const { store, parent } = await seeded();
  const rows = await listGrades({ actor: parent, store });
  assert.deepEqual(rows.map((g) => g.student_id), ['STU-0001']);
});

test('attendance: parent sees only their linked child', async () => {
  const { store, parent } = await seeded();
  const rows = await listAttendance({ actor: parent, store });
  assert.deepEqual(rows.map((a) => a.student_id), ['STU-0001']);
});

test('finance: parent sees only their linked child entries and balances', async () => {
  const { store, parent } = await seeded();
  const out = await listFinanceEntries({ actor: parent, store });
  assert.deepEqual(out.entries.map((e) => e.student_id), ['STU-0001']);
  assert.deepEqual(out.balances.map((b) => b.student_id), ['STU-0001']);
});

test('messaging: parent can only refer to their own child; reads only own messages', async () => {
  const { store, parent, school } = await seeded();
  await assert.rejects(
    sendMessage({ actor: parent, store, to_user_id: school.user_id, kind: 'parent', body: 'hi', student_id: 'STU-0002' }),
    (e) => e.code === 'permission-denied');
  await sendMessage({ actor: parent, store, to_user_id: school.user_id, kind: 'parent', body: 'hello', student_id: 'STU-0001' });
  const rows = await listMessages({ actor: parent, store });
  assert.ok(rows.length >= 1 && rows.every((m) => m.from === parent.user_id || m.to === parent.user_id));
});

test('analytics: parent gets only their child in "me"', async () => {
  const { store, parent } = await seeded();
  const out = await getAnalytics({ actor: parent, store });
  assert.equal(out.role, 'parent');
  assert.equal(out.me.student_id, 'STU-0001');
});

test('report card: own child allowed, another child denied', async () => {
  const { store, parent } = await seeded();
  const own = await getReportCard({ actor: parent, store, student_id: 'STU-0001' });
  assert.ok(own.report_card && typeof own.csv === 'string');
  assert.ok(!JSON.stringify(own).includes('STU-0002'));
  await assert.rejects(getReportCard({ actor: parent, store, student_id: 'STU-0002' }), (e) => e.code === 'permission-denied');
});

test('school summary: parent sees only their own record, no roster', async () => {
  const { store, parent } = await seeded();
  const out = await getSchoolSummary(store, { actor: parent });
  assert.deepEqual(out.students.map((s) => s.student_id), ['STU-0001']);
  assert.equal(out.teachers.length, 0);
});

test('portal: parent view contains only the linked child', async () => {
  const { store, parent } = await seeded();
  const out = await getPortal({ actor: parent, store });
  assert.equal(out.role, 'parent');
  assert.ok(out.grades.every((g) => g.student_id === 'STU-0001'));
  assert.ok(out.attendance.every((a) => a.student_id === 'STU-0001'));
  assert.ok(!JSON.stringify(out).includes('STU-0002'));
});

test('trusted grade store (sms-store): parent scoped via /parents, cross-child filter denied', async () => {
  const db = createFakeFirestore({
    users: {
      t1: { user_id: 't1', email: 't1@stardomschool.edu', role: 'teacher' },
      p1: { user_id: 'p1', email: 'p1@stardomschool.edu', role: 'parent' },
    },
    classes: { c7: { class_id: 'c7', name: 'Grade 7 ELA', subject_id: 'ela', teacher_id: 't1', student_ids: ['s1', 's2'] } },
    parents: { 'daw-hla': { parent_id: 'daw-hla', uid: 'p1', student_id: 's1' } },
  });
  const api = createSmsApi({ db, now: () => '2026-12-16T10:00:00Z' });
  await api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 85 }, { auth: { uid: 't1' } });
  await api.submitGrade({ student_id: 's2', class_id: 'c7', score_percent: 55 }, { auth: { uid: 't1' } });
  const store = createGradeStore({ db });
  const out = await store.getGrades({}, { uid: 'p1', role: 'parent' });
  assert.deepEqual(out.grades.map((g) => g.student_id), ['s1']);
  await assert.rejects(store.getGrades({ student_id: 's2' }, { uid: 'p1', role: 'parent' }), (e) => e.code === 'permission-denied');
});
