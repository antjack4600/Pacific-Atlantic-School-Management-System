import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLES,
  ATTENDANCE_STATUSES,
  GRADE_LETTERS,
  isValidUser,
  isValidGrade,
  isValidAttendance,
  isValidClass,
  isValidSubject,
} from '../sms/sms-types.mjs';
import { gradeFromPercent } from '../sms/grading.mjs';

const ISO = '2026-11-20T09:00:00Z';

test('grade band letters are the American-scale bands', () => {
  assert.deepEqual(GRADE_LETTERS, ['A', 'B', 'C', 'F']);
});

test('Phase-1 user roles are the four SMS identity roles', () => {
  assert.deepEqual(ROLES, ['admin', 'teacher', 'student', 'parent']);
});

test('valid user doc passes the Phase-1 identity schema', () => {
  assert.equal(isValidUser({
    user_id: 'u1',
    email: 'admin@stardomschool.edu',
    role: 'admin',
    display_name: 'Admin',
    created_at: '2026-08-24T00:00:00Z',
  }), true);
});

test('user rejects an unknown role', () => {
  assert.equal(isValidUser({ user_id: 'u1', email: 'a@b.c', role: 'administrator' }), false);
});

test('user requires user_id, email and role', () => {
  assert.equal(isValidUser({ email: 'a@b.c', role: 'student' }), false);
  assert.equal(isValidUser({ user_id: 'u1', role: 'student' }), false);
  assert.equal(isValidUser({ user_id: 'u1', email: 'a@b.c' }), false);
});

test('valid attendance doc passes the Phase-1 schema', () => {
  assert.equal(isValidAttendance({
    student_id: 'u2',
    class_id: 'c7',
    status: 'present',
    teacher_id: 'u3',
    recorded_by: 'u3',
    taken_at: ISO,
  }), true);
});

test('attendance status is limited to present/absent/tardy/leave', () => {
  for (const status of ATTENDANCE_STATUSES) {
    assert.equal(isValidAttendance({
      student_id: 'u2', class_id: 'c7', status, teacher_id: 'u3', recorded_by: 'u3', taken_at: ISO,
    }), true);
  }
  assert.equal(isValidAttendance({ student_id: 'u2', class_id: 'c7', status: 'late', teacher_id: 'u3', recorded_by: 'u3', taken_at: ISO }), false);
  assert.equal(isValidAttendance({ student_id: 'u2', class_id: 'c7', status: 'Present', teacher_id: 'u3', recorded_by: 'u3', taken_at: ISO }), false);
});

test('attendance requires student, class, status, teacher, recorder and timestamp', () => {
  const base = { student_id: 'u2', class_id: 'c7', status: 'absent', teacher_id: 'u3', recorded_by: 'u3', taken_at: ISO };
  assert.equal(isValidAttendance({ ...base, student_id: undefined }), false);
  assert.equal(isValidAttendance({ ...base, class_id: undefined }), false);
  assert.equal(isValidAttendance({ ...base, status: undefined }), false);
  assert.equal(isValidAttendance({ ...base, teacher_id: undefined }), false);
  assert.equal(isValidAttendance({ ...base, recorded_by: undefined }), false);
  assert.equal(isValidAttendance({ ...base, taken_at: undefined }), false);
});

test('grade doc scoring 70 resolves to the passing C band', () => {
  assert.equal(isValidGrade({
    student_id: 'u2',
    teacher_id: 'u3',
    subject_id: 'math',
    score_percent: 70,
    letter: 'C',
    passed: true,
    level: 'C',
    term: '2026-2027-T1',
    graded_by: 'u3',
    graded_at: ISO,
  }), true);
});

test('grade doc scoring 69 resolves to the failing F band', () => {
  assert.equal(isValidGrade({
    student_id: 'u2',
    score_percent: 69,
    letter: 'F',
    passed: false,
    level: 'F',
    graded_by: 'u3',
    graded_at: ISO,
  }), true);
});

test('grade denormalized letter/passed/level follow Task 1 gradeFromPercent', () => {
  for (const percent of [69, 70, 79.9, 80, 89.95, 90, 100]) {
    const g = gradeFromPercent(percent);
    assert.equal(isValidGrade({
      student_id: 'u2',
      score_percent: percent,
      letter: g.letter,
      passed: g.passed,
      level: g.level,
      graded_by: 'u3',
      graded_at: ISO,
    }), true, `grade doc must accept the grade derived for ${percent}`);
  }
});

test('grade doc rejects denormalized fields that disagree with score_percent', () => {
  // 70 must band to C and pass; a doc claiming F is inconsistent.
  assert.equal(isValidGrade({
    student_id: 'u2', score_percent: 70, letter: 'F', passed: false, level: 'F', graded_by: 'u3', graded_at: ISO,
  }), false);
  // 70 must be passed; a doc claiming passed=false is inconsistent.
  assert.equal(isValidGrade({
    student_id: 'u2', score_percent: 70, letter: 'C', passed: false, level: 'C', graded_by: 'u3', graded_at: ISO,
  }), false);
});

test('grade accepts scores across the 0-100 range and rejects out-of-range or non-numeric scores', () => {
  assert.equal(isValidGrade({ student_id: 'u2', score_percent: 0, letter: 'F', passed: false, level: 'F', graded_by: 'u3', graded_at: ISO }), true);
  assert.equal(isValidGrade({ student_id: 'u2', score_percent: 100, letter: 'A', passed: true, level: 'A', graded_by: 'u3', graded_at: ISO }), true);
  assert.equal(isValidGrade({ student_id: 'u2', score_percent: 89.95, letter: 'A', passed: true, level: 'A', graded_by: 'u3', graded_at: ISO }), true);
  assert.equal(isValidGrade({ student_id: 'u2', score_percent: 101, letter: 'A', passed: true, level: 'A', graded_by: 'u3', graded_at: ISO }), false);
  assert.equal(isValidGrade({ student_id: 'u2', score_percent: -1, letter: 'F', passed: false, level: 'F', graded_by: 'u3', graded_at: ISO }), false);
  assert.equal(isValidGrade({ student_id: 'u2', score_percent: '70', letter: 'C', passed: true, level: 'C', graded_by: 'u3', graded_at: ISO }), false);
  assert.equal(isValidGrade({ student_id: 'u2', score_percent: NaN, letter: 'C', passed: true, level: 'C', graded_by: 'u3', graded_at: ISO }), false);
});

test('grade requires student_id, score_percent, letter, passed, level, graded_by and graded_at', () => {
  const base = { student_id: 'u2', score_percent: 85, letter: 'B', passed: true, level: 'B', graded_by: 'u3', graded_at: ISO };
  for (const field of ['student_id', 'score_percent', 'letter', 'passed', 'level', 'graded_by', 'graded_at']) {
    const doc = { ...base };
    delete doc[field];
    assert.equal(isValidGrade(doc), false, `grade must require ${field}`);
  }
});

test('grade accepts optional teacher_id, subject_id and term alongside required fields', () => {
  assert.equal(isValidGrade({
    student_id: 'u2',
    teacher_id: 'u3',
    subject_id: 'math',
    score_percent: 85,
    letter: 'B',
    passed: true,
    level: 'B',
    term: '2026-2027-T1',
    graded_by: 'u3',
    graded_at: ISO,
  }), true);
});

test('valid class doc passes the Phase-1 schema', () => {
  assert.equal(isValidClass({
    class_id: 'c7',
    name: 'Grade 7 ELA',
    subject_id: 'ela',
    teacher_id: 'u3',
    grade_level: '7',
    room: '12',
    student_ids: ['u2', 'u4'],
  }), true);
});

test('class requires class_id, name, subject_id and teacher_id', () => {
  assert.equal(isValidClass({ name: 'Grade 7 ELA', subject_id: 'ela', teacher_id: 'u3' }), false);
  assert.equal(isValidClass({ class_id: 'c7', subject_id: 'ela', teacher_id: 'u3' }), false);
  assert.equal(isValidClass({ class_id: 'c7', name: 'Grade 7 ELA', teacher_id: 'u3' }), false);
  assert.equal(isValidClass({ class_id: 'c7', name: 'Grade 7 ELA', subject_id: 'ela' }), false);
});

test('valid subject doc passes the Phase-1 schema', () => {
  assert.equal(isValidSubject({
    subject_id: 'ela',
    name: 'English Language Arts',
    description: 'Reading and writing',
  }), true);
});

test('subject requires subject_id and name', () => {
  assert.equal(isValidSubject({ subject_id: 'ela' }), false);
  assert.equal(isValidSubject({ name: 'English Language Arts' }), false);
});
