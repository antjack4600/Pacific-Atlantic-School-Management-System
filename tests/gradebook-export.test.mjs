import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradesToCsv, csvEscape, gradesToXlsx, GRADEBOOK_COLUMNS } from '../app/gradebook-export.mjs';

const g = (o) => ({
  student_id: 's1', subject_id: 'math', term: 'T1', score_percent: 85, letter: 'B', passed: true, level: 'B',
  teacher_id: 't1', graded_by: 't1', graded_at: '2026-11-29T10:00:00Z', ...o,
});

test('CSV header = gradebook columns; flat scalars; passed as true/false', () => {
  const csv = gradesToCsv([g({ passed: true }), g({ student_id: 's2', passed: false, letter: 'F', score_percent: 50, level: 'F' })]);
  const lines = csv.trim().split(/\r\n/);
  assert.equal(lines[0], GRADEBOOK_COLUMNS.join(','));
  assert.ok(lines[1].includes('s1'));
  assert.ok(lines[1].includes('85'));
  assert.ok(lines[1].includes('true'));
  assert.ok(lines[2].includes('s2'));
  assert.ok(lines[2].includes('false'));
  assert.ok(lines[2].includes('F'));
});

test('CSV escaping quotes commas/quotes/newlines (RFC-4180)', () => {
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('a"b'), '"a""b"');
  assert.equal(csvEscape('a\nb'), '"a\nb"');
  assert.equal(csvEscape('plain'), 'plain');
  assert.equal(csvEscape(null), '');
  assert.equal(csvEscape(undefined), '');
});

test('empty gradebook -> header only', () => {
  assert.equal(gradesToCsv([]).trim(), GRADEBOOK_COLUMNS.join(','));
});

test('XLSX produces a non-empty workbook buffer', async () => {
  const buf = await gradesToXlsx([g({}), g({ student_id: 's2', score_percent: 69, letter: 'F', passed: false, level: 'F' })]);
  assert.ok(Buffer.isBuffer(buf));
  assert.ok(buf.length > 100);
  // XLSX is a ZIP; starts with 'PK'
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4b);
});
