import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPortal, PORTAL_ROLES } from '../app/portals.mjs';

const data = () => ({
  classes: [
    { class_id: 'c1', name: 'G7 ELA', subject_id: 'ela', teacher_id: 't1', student_ids: ['s1', 's2'] },
    { class_id: 'c2', name: 'G8 Math', subject_id: 'math', teacher_id: 't2', student_ids: ['s3'] },
  ],
  students: [
    { student_id: 's1', name: 'Alice' }, { student_id: 's2', name: 'Bob' }, { student_id: 's3', name: 'Cy' },
  ],
  teachers: [{ teacher_id: 't1', name: 'T One' }, { teacher_id: 't2', name: 'T Two' }],
  grades: [
    { grade_id: 'g1', student_id: 's1', teacher_id: 't1', subject_id: 'ela', score_percent: 85, letter: 'B', passed: true, level: 'B', graded_at: '2026-11-20T00:00:00Z' },
    { grade_id: 'g2', student_id: 's2', teacher_id: 't1', subject_id: 'ela', score_percent: 65, letter: 'F', passed: false, level: 'F', graded_at: '2026-11-21T00:00:00Z' },
    { grade_id: 'g3', student_id: 's3', teacher_id: 't2', subject_id: 'math', score_percent: 90, letter: 'A', passed: true, level: 'A', graded_at: '2026-11-22T00:00:00Z' },
  ],
  attendance: [
    { student_id: 's1', class_id: 'c1', status: 'present', teacher_id: 't1', taken_at: '2026-11-25T00:00:00Z' },
    { student_id: 's1', class_id: 'c1', status: 'absent', teacher_id: 't1', taken_at: '2026-11-26T00:00:00Z' },
    { student_id: 's3', class_id: 'c2', status: 'tardy', teacher_id: 't2', taken_at: '2026-11-26T00:00:00Z' },
  ],
  parents: [{ parent_id: 'p1', student_id: 's1' }],
});

test('PORTAL_ROLES = teacher/student/parent', () => assert.deepEqual(PORTAL_ROLES, ['teacher', 'student', 'parent']));

test('teacher portal: own classes, roster, own grades, own attendance, can grade', () => {
  const p = buildPortal('teacher', 't1', data());
  assert.equal(p.role, 'teacher'); assert.equal(p.readOnly, false); assert.equal(p.canGrade, true);
  assert.deepEqual(p.classes.map((c) => c.class_id), ['c1']);
  assert.deepEqual(p.students.map((s) => s.student_id).sort(), ['s1', 's2']);
  assert.deepEqual(p.grades.map((g) => g.grade_id), ['g1', 'g2']); // only teacher t1
  assert.equal(p.attendance.length, 2); // s1 present + absent in c1
  assert.ok(!p.grades.some((g) => g.teacher_id === 't2'));
  assert.ok(!p.attendance.some((a) => a.class_id === 'c2'));
});

test('student portal: own record, own grades, own attendance, read-only', () => {
  const p = buildPortal('student', 's1', data());
  assert.equal(p.readOnly, true); assert.equal(p.canGrade, false);
  assert.equal(p.student?.student_id, 's1');
  assert.deepEqual(p.classes.map((c) => c.class_id), ['c1']); // class containing student
  assert.deepEqual(p.grades.map((g) => g.grade_id), ['g1']); // only own
  assert.equal(p.attendance.length, 2); // own attendance
  assert.ok(p.attendance.every((a) => a.student_id === 's1'));
  assert.ok(!p.grades.some((g) => g.student_id === 's3'));
});

test('parent portal: linked child only, read-only; no linked child -> empty', () => {
  const p = buildPortal('parent', 'p1', data());
  assert.equal(p.readOnly, true); assert.equal(p.canGrade, false);
  assert.equal(p.student?.student_id, 's1'); // linked child
  assert.deepEqual(p.grades.map((g) => g.grade_id), ['g1']); // child grades
  assert.ok(p.attendance.every((a) => a.student_id === 's1')); // child attendance

  const none = buildPortal('parent', 'pX', data());
  assert.equal(none.student, null);
  assert.deepEqual(none.grades, []);
  assert.deepEqual(none.attendance, []);
});

test('unknown role -> error', () => {
  assert.throws(() => buildPortal('principal', 'x', data()), /unknown role|permission-denied/i);
});
