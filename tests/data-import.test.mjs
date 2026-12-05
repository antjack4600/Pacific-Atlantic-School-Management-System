import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, importRows, importSpreadsheet, IMPORT_TYPES } from '../app/data-import.mjs';

test('CSV parse: header, quotes, commas, newlines, CRLF', () => {
  const csv = 'student_id,name,grade_level\r\ns1,"Smith, John",7\ns2,"He said ""hi""",8\ns3,"multi\nline",9\n';
  const rows = parseCsv(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].name, 'Smith, John');
  assert.equal(rows[1].name, 'He said "hi"');
  assert.equal(rows[2].name, 'multi\nline');
  assert.equal(rows[0].grade_level, '7');
});

test('students import normalizes + requires id/name', async () => {
  const r = await importRows('students', [
    { student_id: 'S1', name: 'Alice', grade_level: '7' },
    { name: 'Bob' },                                   // id from name
    { student_id: '', name: '' },                      // invalid
  ]);
  assert.equal(r.imported, 2);
  assert.equal(r.errors.length, 1);
  assert.equal(r.valid[0].student_id, 's1');
  assert.equal(r.valid[1].student_id, 'bob');
});

test('classes import builds roster + validates', async () => {
  const r = await importRows('classes', [{ class_id: 'C1', name: 'G7', subject_id: 'math', teacher_id: 't1', student_ids: 's1;s2, s3' }]);
  assert.equal(r.valid[0].class_id, 'c1');
  assert.deepEqual(r.valid[0].student_ids, ['s1', 's2', 's3']);
});

test('attendance requires valid status + ids', async () => {
  const r = await importRows('attendance', [
    { student_id: 's1', class_id: 'c1', status: 'present', teacher_id: 't1', date: '2026-11-30' },
    { student_id: 's1', class_id: 'c1', status: 'late' },   // invalid status
    { student_id: 's1', class_id: 'c1', status: 'present', date: '2026-11-30' }, // missing teacher -> invalid
  ]);
  assert.equal(r.imported, 1); assert.equal(r.errors.length, 2);
  assert.ok(ATTENDANCE_OK(r.valid[0].status));
});
function ATTENDANCE_OK(s) { return ['present', 'absent', 'tardy', 'leave'].includes(s); }

test('GRADES: single authority — caller letter ignored; re-derived; range checked; isValidGrade', async () => {
  const r = await importRows('grades', [
    { student_id: 's1', score_percent: '85', letter: 'F', passed: 'false', level: 'F', subject_id: 'math' }, // caller fields ignored
    { student_id: 's1', score_percent: '69.9' },                                                            // F
    { student_id: 's1', score_percent: '70' },                                                              // C pass
    { student_id: 's1', score_percent: '101' },                                                             // invalid
    { student_id: 's1', score_percent: 'abc' },                                                             // invalid
    { score_percent: '80' },                                                                                 // no student
  ]);
  assert.equal(r.imported, 3);
  assert.equal(r.errors.length, 3);
  assert.equal(r.valid[0].letter, 'B'); assert.equal(r.valid[0].passed, true); assert.equal(r.valid[0].level, 'B'); // NOT caller 'F'
  assert.equal(r.valid[1].letter, 'F'); assert.equal(r.valid[2].letter, 'C');
});

test('importSpreadsheet parses CSV text end-to-end', async () => {
  const csv = 'student_id,score_percent,subject_id\ns1,85,math\ns2,65,math\n';
  const r = await importSpreadsheet('grades', 'grades.csv', csv);
  assert.equal(r.imported, 2); assert.equal(r.valid[0].letter, 'B'); assert.equal(r.valid[1].letter, 'F');
});

test('unknown type rejected', async () => { await assert.rejects(() => importRows('nope', []), /unknown import type/); });
test('IMPORT_TYPES', () => { assert.ok(IMPORT_TYPES.includes('grades') && IMPORT_TYPES.includes('attendance')); });
