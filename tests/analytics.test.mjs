import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cohortAverage, studentPercentile, attendanceAggregate, staffingRatio } from '../app/analytics.mjs';

// Fixture: one teacher, one subject, one term, three students.
const COHORT_GRADES = [
  { student_id: 's1', teacher_id: 't1', subject_id: 'science', term: '2026-2', score_percent: 85 },
  { student_id: 's2', teacher_id: 't1', subject_id: 'science', term: '2026-2', score_percent: 70 },
  { student_id: 's3', teacher_id: 't1', subject_id: 'science', term: '2026-2', score_percent: 90 },
];

test('cohortAverage averages the cohort scores for subject+term', () => {
  const avg = cohortAverage(COHORT_GRADES, { subject_id: 'science', term: '2026-2' });
  assert.ok(avg != null);
  assert.ok(Math.abs(avg - (85 + 70 + 90) / 3) < 0.01, `expected ~81.67, got ${avg}`);
});

test('cohortAverage returns null for an empty cohort', () => {
  assert.equal(cohortAverage([], { subject_id: 'science', term: '2026-2' }), null);
});

test('cohortAverage ignores other subjects and terms', () => {
  const mixed = [
    { student_id: 's1', teacher_id: 't1', subject_id: 'math', term: '2026-2', score_percent: 99 },
    { student_id: 's2', teacher_id: 't1', subject_id: 'science', term: '2026-2', score_percent: 70 },
  ];
  assert.equal(cohortAverage(mixed, { subject_id: 'science', term: '2026-2' }), 70);
});

test('studentPercentile returns 0-100 rank within the cohort (no names)', () => {
  // cohort scores [85, 70, 90]; s1 (85) -> 1 peer below / (n-1=2) -> 50
  assert.equal(studentPercentile(COHORT_GRADES, { student_id: 's1', subject_id: 'science', term: '2026-2' }), 50);
  // s3 (90) -> 2 peers below -> 100
  assert.equal(studentPercentile(COHORT_GRADES, { student_id: 's3', subject_id: 'science', term: '2026-2' }), 100);
  // s2 (70) -> 0 peers below -> 0
  assert.equal(studentPercentile(COHORT_GRADES, { student_id: 's2', subject_id: 'science', term: '2026-2' }), 0);
});

test('studentPercentile handles a single-student cohort as 100', () => {
  assert.equal(studentPercentile([COHORT_GRADES[0]], { student_id: 's1', subject_id: 'science', term: '2026-2' }), 100);
});

test('attendanceAggregate computes status counts + rate', () => {
  const att = [
    { class_id: 'c1', student_id: 's1', status: 'present', taken_at: '2026-11-30T10:00:00Z' },
    { class_id: 'c1', student_id: 's2', status: 'absent', taken_at: '2026-11-30T10:05:00Z' },
    { class_id: 'c1', student_id: 's3', status: 'tardy', taken_at: '2026-11-30T10:10:00Z' },
    { class_id: 'c1', student_id: 's4', status: 'present', taken_at: '2026-11-30T10:15:00Z' },
  ];
  const agg = attendanceAggregate(att, { class_id: 'c1' });
  assert.deepEqual(agg, { present: 2, absent: 1, tardy: 1, leave: 0, rate: 0.5 });
});

test('attendanceAggregate returns zeroed aggregate for unknown class', () => {
  const agg = attendanceAggregate([], { class_id: 'nope' });
  assert.deepEqual(agg, { present: 0, absent: 0, tardy: 0, leave: 0, rate: 0 });
});

test('staffingRatio computes student/teacher ratio for a school', () => {
  const students = [
    { school_id: 'pacific-atlantic', student_id: 's1' },
    { school_id: 'pacific-atlantic', student_id: 's2' },
    { school_id: 'pacific-atlantic', student_id: 's3' },
  ];
  const teachers = [
    { school_id: 'pacific-atlantic', teacher_id: 't1', name: 'Ada' },
    { school_id: 'pacific-atlantic', teacher_id: 't2', name: 'Bob' },
  ];
  assert.equal(staffingRatio(students, teachers, { school_id: 'pacific-atlantic' }), 1.5);
});

test('staffingRatio returns null when there are no teachers', () => {
  assert.equal(staffingRatio([{ school_id: 'pacific-atlantic', student_id: 's1' }], [], { school_id: 'pacific-atlantic' }), null);
});

import { questionMissStats } from '../app/analytics.mjs';

test('questionMissStats reports missed_count/total_count/miss_rate per question for a worksheet', () => {
  const rows = [
    { worksheet_id: '100001', student_id: 's1', question_id: 'q1', correct: false },
    { worksheet_id: '100001', student_id: 's2', question_id: 'q1', correct: true },
    { worksheet_id: '100001', student_id: 's3', question_id: 'q1', correct: false },
    { worksheet_id: '100001', student_id: 's1', question_id: 'q2', correct: true },
    { worksheet_id: '100001', student_id: 's2', question_id: 'q2', correct: true },
    { worksheet_id: '100001', student_id: 's3', question_id: 'q2', correct: false },
    { worksheet_id: '999999', student_id: 's1', question_id: 'q1', correct: false }, // other worksheet ignored
  ];
  const stats = questionMissStats(rows, { worksheet_id: '100001' });
  assert.deepEqual(stats, [
    { question_id: 'q1', missed_count: 2, total_count: 3, miss_rate: 66.67 },
    { question_id: 'q2', missed_count: 1, total_count: 3, miss_rate: 33.33 },
  ]);
});

test('questionMissStats counts distinct student_id per question and returns [] for empty', () => {
  const rows = [
    { worksheet_id: '100001', student_id: 's1', question_id: 'q1', correct: false },
    { worksheet_id: '100001', student_id: 's1', question_id: 'q1', correct: false }, // duplicate student ignored
  ];
  assert.deepEqual(questionMissStats(rows, { worksheet_id: '100001' }), [
    { question_id: 'q1', missed_count: 1, total_count: 1, miss_rate: 100 },
  ]);
  assert.deepEqual(questionMissStats([], { worksheet_id: '100001' }), []);
});
