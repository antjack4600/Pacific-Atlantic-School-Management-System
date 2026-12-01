import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReportCard, reportCardToCsv } from '../app/report-card.mjs';

const g = (o) => ({ student_id: 's1', score_percent: 80, letter: 'B', passed: true, level: 'B', graded_at: '2026-11-30T00:00:00Z', ...o });

test('report card: accumulative term score per subject + overall; academic only', () => {
  const grades = [
    g({ subject_id: 'math', score_percent: 80, term: 'T1' }),
    g({ subject_id: 'math', score_percent: 90, term: 'T1' }),
    g({ subject_id: 'ela', score_percent: 70, term: 'T1' }),
    g({ subject_id: 'ela', score_percent: 60, term: 'T1' }),   // F component but accumulative ela = 65 -> F
    g({ subject_id: 'math', score_percent: 100, term: 'T2' }), // other term excluded
    g({ student_id: 's2', subject_id: 'math', score_percent: 100, term: 'T1' }), // other student excluded
  ];
  const rc = buildReportCard(grades, 's1', 'T1');
  assert.equal(rc.based_on, 'academic scores only');
  const math = rc.subjects.find((s) => s.subject_id === 'math');
  const ela = rc.subjects.find((s) => s.subject_id === 'ela');
  assert.equal(math.count, 2); assert.equal(math.accumulative_score_percent, 85); assert.equal(math.letter, 'B');
  assert.equal(ela.accumulative_score_percent, 65); assert.equal(ela.letter, 'F'); assert.equal(ela.passed, false);
  // overall accumulative across academic scores
  assert.equal(rc.overall.grades_counted, 4);
  assert.equal(rc.overall.accumulative_score_percent, 75); // (80+90+70+60)/4
  assert.equal(rc.overall.letter, 'C'); // 75 -> C
  // not attendance/integrity
  assert.ok(!('attendance' in rc) && !('integrity' in rc));
});

test('no grades -> zeroed overall F (not thrown)', () => {
  const rc = buildReportCard([], 's1', 'T1');
  assert.equal(rc.overall.accumulative_score_percent, 0); assert.equal(rc.overall.letter, 'F'); assert.equal(rc.subjects.length, 0);
});

test('reportCardToCsv spreadsheet-compatible flat rows + OVERALL', () => {
  const rc = buildReportCard([g({ subject_id: 'math', score_percent: 90, term: 'T1' })], 's1', 'T1');
  const csv = reportCardToCsv(rc);
  assert.ok(csv.includes('accumulative_score_percent'));
  assert.ok(csv.includes('OVERALL'));
  assert.ok(csv.includes('math'));
});
