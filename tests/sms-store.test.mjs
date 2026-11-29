import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGradeStore, SmsError } from '../sms/sms-store.mjs';
import { createFakeFirestore } from './helpers/fake-firestore.mjs';

const NOW = '2026-11-29T10:00:00Z';

const TEACHER = { uid: 't1', role: 'teacher' };
const OTHER_TEACHER = { uid: 't2', role: 'teacher' };
const ADMIN = { uid: 'admin1', role: 'admin' };
const STUDENT = { uid: 's1', role: 'student' };
const PARENT = { uid: 'p1', role: 'parent' };

function seedSchool() {
  return createFakeFirestore({
    classes: {
      c7: { class_id: 'c7', name: 'Grade 7 ELA', subject_id: 'ela', teacher_id: 't1', student_ids: ['s1', 's2'] },
      c8: { class_id: 'c8', name: 'Grade 8 Math', subject_id: 'math', teacher_id: 't2', student_ids: ['s3'] },
      // Class with no roster array yet: Phase-1 classes may omit student_ids.
      c9: { class_id: 'c9', name: 'Grade 9 Science', subject_id: 'sci', teacher_id: 't1' },
    },
    parents: {
      p1: { parent_id: 'p1', student_id: 's1' },
    },
  });
}

function makeStore(db = seedSchool()) {
  return { db, store: createGradeStore({ db, now: () => NOW }) };
}

async function expectSmsError(fn, code) {
  await assert.rejects(fn, (err) => {
    assert.ok(err instanceof SmsError, `expected SmsError, got ${err?.constructor?.name}: ${err?.message}`);
    assert.equal(err.code, code);
    return true;
  });
}

test('teacher submits a grade for their own class and the store persists the ruled grade doc', async () => {
  const { db, store } = makeStore();

  const saved = await store.submitGrade({
    student_id: 's1',
    class_id: 'c7',
    score_percent: 85,
  }, TEACHER);

  assert.deepEqual(saved, {
    grade_id: saved.grade_id,
    student_id: 's1',
    teacher_id: 't1',
    subject_id: 'ela',
    score_percent: 85,
    letter: 'B',
    passed: true,
    level: 'B',
    graded_by: 't1',
    graded_at: NOW,
  });
  assert.equal(typeof saved.grade_id, 'string');

  const persisted = db.get('grades', saved.grade_id);
  assert.equal(persisted.score_percent, 85);
  assert.equal(persisted.letter, 'B');
  assert.equal(persisted.passed, true);
  assert.equal(persisted.level, 'B');
  assert.equal(persisted.graded_by, 't1');
  assert.equal(persisted.graded_at, NOW);
  // Ruled Phase-1 shape carries no class_id; class is used for scoping only.
  assert.equal('class_id' in persisted, false);
});

test('store is the only grading authority: caller-supplied letter/passed/level are ignored', async () => {
  const { store } = makeStore();

  const saved = await store.submitGrade({
    student_id: 's1',
    class_id: 'c7',
    score_percent: 40,
    letter: 'A',
    passed: true,
    level: 'A',
  }, TEACHER);

  assert.equal(saved.letter, 'F');
  assert.equal(saved.passed, false);
  assert.equal(saved.level, 'F');
});

test('store derives denormalized fields through the Task 1 authority across band edges', async () => {
  const { store } = makeStore();
  const cases = [[0, 'F', false], [69.9, 'F', false], [70, 'C', true], [79.9, 'C', true], [80, 'B', true], [89.95, 'A', true], [100, 'A', true]];

  for (const [percent, letter, passed] of cases) {
    const saved = await store.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: percent }, TEACHER);
    assert.equal(saved.letter, letter, `${percent} must band to ${letter}`);
    assert.equal(saved.passed, passed, `${percent} passed must be ${passed}`);
    assert.equal(saved.level, letter);
  }
});

test('store rejects scores outside 0-100 or non-numeric as invalid-argument', async () => {
  const { db, store } = makeStore();

  for (const score_percent of [-1, 101, '85', Number.NaN, null, undefined]) {
    await expectSmsError(
      () => store.submitGrade({ student_id: 's1', class_id: 'c7', score_percent }, TEACHER),
      'invalid-argument',
    );
  }
  assert.equal(db.all('grades').length, 0);
});

test('store requires student_id and class_id', async () => {
  const { store } = makeStore();

  await expectSmsError(() => store.submitGrade({ class_id: 'c7', score_percent: 80 }, TEACHER), 'invalid-argument');
  await expectSmsError(() => store.submitGrade({ student_id: 's1', score_percent: 80 }, TEACHER), 'invalid-argument');
  await expectSmsError(() => store.submitGrade({ student_id: '', class_id: 'c7', score_percent: 80 }, TEACHER), 'invalid-argument');
});

test('store rejects an unknown class as not-found', async () => {
  const { store } = makeStore();
  await expectSmsError(() => store.submitGrade({ student_id: 's1', class_id: 'nope', score_percent: 80 }, TEACHER), 'not-found');
});

test('teacher cannot grade a class they do not teach', async () => {
  const { db, store } = makeStore();

  await expectSmsError(
    () => store.submitGrade({ student_id: 's3', class_id: 'c8', score_percent: 90 }, TEACHER),
    'permission-denied',
  );
  assert.equal(db.all('grades').length, 0);
});

test('teacher cannot grade a student who is not on the class roster', async () => {
  const { db, store } = makeStore();

  await expectSmsError(
    () => store.submitGrade({ student_id: 's3', class_id: 'c7', score_percent: 90 }, TEACHER),
    'permission-denied',
  );
  assert.equal(db.all('grades').length, 0);
});

test('teacher may grade when the class has no roster array yet (documented Phase-1 gap)', async () => {
  const { store } = makeStore();
  const saved = await store.submitGrade({ student_id: 's5', class_id: 'c9', score_percent: 75 }, TEACHER);
  assert.equal(saved.letter, 'C');
  assert.equal(saved.teacher_id, 't1');
});

test('teacher writes are always keyed to their own uid as teacher_id', async () => {
  const { store } = makeStore();

  // A teacher cannot claim another teacher's id to slip past the Firestore rules.
  await expectSmsError(
    () => store.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80, teacher_id: 't2' }, TEACHER),
    'permission-denied',
  );

  const saved = await store.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, TEACHER);
  assert.equal(saved.teacher_id, 't1');
  assert.equal(saved.graded_by, 't1');
});

test('admin may grade any class and the grade defaults to the class teacher', async () => {
  const { store } = makeStore();

  const saved = await store.submitGrade({ student_id: 's3', class_id: 'c8', score_percent: 95 }, ADMIN);
  assert.equal(saved.teacher_id, 't2');
  assert.equal(saved.subject_id, 'math');
  assert.equal(saved.graded_by, 'admin1');
  assert.equal(saved.letter, 'A');
});

test('admin may record an explicit subject_id and term', async () => {
  const { store } = makeStore();

  const saved = await store.submitGrade({
    student_id: 's1',
    class_id: 'c7',
    subject_id: 'ela-reading',
    term: '2026-2027-T1',
    score_percent: 72,
  }, ADMIN);

  assert.equal(saved.subject_id, 'ela-reading');
  assert.equal(saved.term, '2026-2027-T1');
});

test('students and parents cannot submit grades', async () => {
  const { db, store } = makeStore();

  await expectSmsError(() => store.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, STUDENT), 'permission-denied');
  await expectSmsError(() => store.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, PARENT), 'permission-denied');
  assert.equal(db.all('grades').length, 0);
});

test('a missing or invalid actor is unauthenticated / permission-denied', async () => {
  const { store } = makeStore();

  await expectSmsError(() => store.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, null), 'unauthenticated');
  await expectSmsError(() => store.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 80 }, { uid: 'x', role: 'principal' }), 'permission-denied');
});

test('getGrades returns the teacher only their own grades, newest first', async () => {
  const { db, store } = makeStore();
  db.put('grades', 'g1', {
    student_id: 's1', teacher_id: 't1', subject_id: 'ela', score_percent: 70, letter: 'C', passed: true, level: 'C',
    graded_by: 't1', graded_at: '2026-11-20T09:00:00Z',
  });
  db.put('grades', 'g2', {
    student_id: 's1', teacher_id: 't1', subject_id: 'ela', score_percent: 92, letter: 'A', passed: true, level: 'A',
    graded_by: 't1', graded_at: '2026-11-27T09:00:00Z',
  });
  db.put('grades', 'g3', {
    student_id: 's3', teacher_id: 't2', subject_id: 'math', score_percent: 65, letter: 'F', passed: false, level: 'F',
    graded_by: 't2', graded_at: '2026-11-28T09:00:00Z',
  });

  const { grades } = await store.getGrades({}, TEACHER);

  assert.deepEqual(grades.map((g) => g.grade_id), ['g2', 'g1']);
  assert.equal(grades[0].letter, 'A');
});

test('a teacher cannot read another teacher\'s gradebook', async () => {
  const { store } = makeStore();
  await expectSmsError(() => store.getGrades({ teacher_id: 't2' }, TEACHER), 'permission-denied');
  await expectSmsError(() => store.getGrades({ student_id: 's3' }, TEACHER), 'permission-denied');
});

test('getGrades scopes students to their own grades', async () => {
  const { db, store } = makeStore();
  db.put('grades', 'g1', { student_id: 's1', teacher_id: 't1', score_percent: 70, letter: 'C', passed: true, level: 'C', graded_by: 't1', graded_at: '2026-11-20T09:00:00Z' });
  db.put('grades', 'g2', { student_id: 's2', teacher_id: 't1', score_percent: 80, letter: 'B', passed: true, level: 'B', graded_by: 't1', graded_at: '2026-11-21T09:00:00Z' });

  const { grades } = await store.getGrades({}, STUDENT);
  assert.deepEqual(grades.map((g) => g.grade_id), ['g1']);

  await expectSmsError(() => store.getGrades({ student_id: 's2' }, STUDENT), 'permission-denied');
});

test('getGrades scopes parents to the child linked on their parent doc', async () => {
  const { db, store } = makeStore();
  db.put('grades', 'g1', { student_id: 's1', teacher_id: 't1', score_percent: 70, letter: 'C', passed: true, level: 'C', graded_by: 't1', graded_at: '2026-11-20T09:00:00Z' });
  db.put('grades', 'g2', { student_id: 's2', teacher_id: 't1', score_percent: 80, letter: 'B', passed: true, level: 'B', graded_by: 't1', graded_at: '2026-11-21T09:00:00Z' });

  const { grades } = await store.getGrades({}, PARENT);
  assert.deepEqual(grades.map((g) => g.grade_id), ['g1']);

  await expectSmsError(() => store.getGrades({ student_id: 's2' }, PARENT), 'permission-denied');
});

test('a parent with no linked child is denied', async () => {
  const { store } = makeStore();
  await expectSmsError(() => store.getGrades({}, { uid: 'p9', role: 'parent' }), 'permission-denied');
});

test('admin getGrades honours filters and returns grade ids', async () => {
  const { db, store } = makeStore();
  db.put('grades', 'g1', { student_id: 's1', teacher_id: 't1', subject_id: 'ela', term: 'T1', score_percent: 70, letter: 'C', passed: true, level: 'C', graded_by: 't1', graded_at: '2026-11-20T09:00:00Z' });
  db.put('grades', 'g2', { student_id: 's1', teacher_id: 't1', subject_id: 'ela', term: 'T2', score_percent: 88, letter: 'B', passed: true, level: 'B', graded_by: 't1', graded_at: '2026-11-21T09:00:00Z' });
  db.put('grades', 'g3', { student_id: 's3', teacher_id: 't2', subject_id: 'math', term: 'T1', score_percent: 60, letter: 'F', passed: false, level: 'F', graded_by: 't2', graded_at: '2026-11-22T09:00:00Z' });

  const all = await store.getGrades({}, ADMIN);
  assert.equal(all.grades.length, 3);

  const filtered = await store.getGrades({ student_id: 's1', subject_id: 'ela', term: 'T2' }, ADMIN);
  assert.deepEqual(filtered.grades.map((g) => g.grade_id), ['g2']);
  assert.equal(filtered.grades[0].score_percent, 88);
});

test('getGrades on an empty gradebook returns an empty list', async () => {
  const { store } = makeStore();
  const { grades } = await store.getGrades({}, ADMIN);
  assert.deepEqual(grades, []);
});

test('createGradeStore requires a Firestore-compatible db', () => {
  assert.throws(() => createGradeStore({}), TypeError);
  assert.throws(() => createGradeStore(), TypeError);
});

test('a class with an explicitly empty roster cannot grade any student', async () => {
  const db = createFakeFirestore({
    classes: { cX: { class_id: 'cX', name: 'X', subject_id: 'sci', teacher_id: 't1', student_ids: [] } },
    parents: {},
  });
  const store = createGradeStore({ db, now: () => NOW });
  await expectSmsError(() => store.submitGrade({ student_id: 's1', class_id: 'cX', score_percent: 80 }, TEACHER), 'permission-denied');
  assert.equal(db.all('grades').length, 0);
});

test('getGrades does not return a persisted grade that fails schema/authority checks', async () => {
  const { db, store } = makeStore();
  // invalid persisted grade: letter mismatches score_percent (bypasses submitGrade single authority)
  db.put('grades', 'bad', { student_id: 's1', teacher_id: 't1', score_percent: 0, letter: 'A', passed: true, level: 'A', graded_by: 't1', graded_at: NOW });
  db.put('grades', 'good', { student_id: 's1', teacher_id: 't1', score_percent: 80, letter: 'B', passed: true, level: 'B', graded_by: 't1', graded_at: NOW });
  const { grades } = await store.getGrades({}, ADMIN);
  assert.deepEqual(grades.map((g) => g.grade_id), ['good']);
});

test('no-roster class: filtered read is consistent with write (denied before, allowed after a grade)', async () => {
  const db = createFakeFirestore({
    classes: { c9: { class_id: 'c9', name: 'S', subject_id: 'sci', teacher_id: 't1' } },
    parents: {},
  });
  const store = createGradeStore({ db, now: () => NOW });

  // no roster array yet: cannot prove student membership; nothing graded yet -> denied
  await expectSmsError(() => store.getGrades({ student_id: 's5' }, TEACHER), 'permission-denied');

  // no-roster class lets the teacher write a grade for the student...
  await store.submitGrade({ student_id: 's5', class_id: 'c9', score_percent: 75 }, TEACHER);

  // ...and then filtered read of that student is allowed (grade-presence)
  const { grades } = await store.getGrades({ student_id: 's5' }, TEACHER);
  assert.equal(grades.length, 1);
  assert.equal(grades[0].student_id, 's5');
});
