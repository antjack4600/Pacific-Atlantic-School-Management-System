import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSmsApi, SmsError } from '../sms/sms-api.mjs';
import { createFakeFirestore } from './helpers/fake-firestore.mjs';

const NOW = '2026-11-29T10:00:00Z';

function seedSchool() {
  return createFakeFirestore({
    users: {
      t1: { user_id: 't1', email: 't1@stardomschool.edu', role: 'teacher' },
      t2: { user_id: 't2', email: 't2@stardomschool.edu', role: 'teacher' },
      admin1: { user_id: 'admin1', email: 'admin@stardomschool.edu', role: 'admin' },
      s1: { user_id: 's1', email: 's1@stardomschool.edu', role: 'student' },
      ghost: { user_id: 'ghost', email: 'ghost@stardomschool.edu', role: 'librarian' },
    },
    classes: {
      c7: { class_id: 'c7', name: 'Grade 7 ELA', subject_id: 'ela', teacher_id: 't1', student_ids: ['s1'] },
    },
    parents: {
      p1: { parent_id: 'p1', student_id: 's1' },
    },
  });
}

function makeApi(db = seedSchool()) {
  return { db, api: createSmsApi({ db, now: () => NOW }) };
}

const ctx = (uid) => ({ auth: { uid } });

async function expectSmsError(fn, code) {
  await assert.rejects(fn, (err) => {
    assert.ok(err instanceof SmsError, `expected SmsError, got ${err?.constructor?.name}: ${err?.message}`);
    assert.equal(err.code, code);
    return true;
  });
}

test('createSmsApi requires a Firestore-compatible db', () => {
  assert.throws(() => createSmsApi({}), TypeError);
  assert.throws(() => createSmsApi(), TypeError);
});

test('callable submitGrade rejects an unauthenticated call', async () => {
  const { api } = makeApi();
  await expectSmsError(() => api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, {}), 'unauthenticated');
  await expectSmsError(() => api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, null), 'unauthenticated');
});

test('callable resolves the caller role from /users and rejects unknown roles', async () => {
  const { api } = makeApi();
  await expectSmsError(() => api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, ctx('ghost')), 'permission-denied');
  await expectSmsError(() => api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, ctx('nobody')), 'permission-denied');
});

test('teacher submits a grade through the callable and it lands in the gradebook', async () => {
  const { db, api } = makeApi();

  const grade = await api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 85 }, ctx('t1'));

  assert.equal(grade.letter, 'B');
  assert.equal(grade.passed, true);
  assert.equal(grade.graded_by, 't1');
  assert.equal(grade.graded_at, NOW);
  assert.equal(db.get('grades', grade.grade_id).score_percent, 85);
});

test('callable getGrades returns { grades } scoped to the caller', async () => {
  const { api } = makeApi();
  await api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 70 }, ctx('t1'));

  const teacherView = await api.getGrades({}, ctx('t1'));
  assert.equal(teacherView.grades.length, 1);
  assert.equal(teacherView.grades[0].letter, 'C');

  const studentView = await api.getGrades({}, ctx('s1'));
  assert.equal(studentView.grades.length, 1);

  const parentView = await api.getGrades({}, ctx('p1'));
  assert.equal(parentView.grades.length, 1);

  const adminView = await api.getGrades({}, ctx('admin1'));
  assert.equal(adminView.grades.length, 1);
});

test('callable refuses grade writes from students and parents', async () => {
  const { db, api } = makeApi();
  await expectSmsError(() => api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, ctx('s1')), 'permission-denied');
  await expectSmsError(() => api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, ctx('p1')), 'permission-denied');


  assert.equal(db.all('grades').length, 0);
});

test('callable surfaces store validation as invalid-argument', async () => {
  const { api } = makeApi();
  await expectSmsError(() => api.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 140 }, ctx('t1')), 'invalid-argument');
  await expectSmsError(() => api.submitGrade({ student_id: 's1', class_id: 'c7' }, ctx('t1')), 'invalid-argument');
});
