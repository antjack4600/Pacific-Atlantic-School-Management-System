import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attendanceFromScan, rosterAttendance } from '../app/attendance-writes.mjs';

test('attendanceFromScan maps a QR scan to an attendance record marking present', () => {
  const att = attendanceFromScan({
    student_id: 's1', class_id: 'c1', status: 'present', teacher_id: 't1', recorded_by: 's1', taken_at: '2026-12-04T10:00:00Z',
  });
  assert.equal(att.student_id, 's1');
  assert.equal(att.class_id, 'c1');
  assert.equal(att.status, 'present');
  assert.equal(att.teacher_id, 't1');
  assert.equal(att.recorded_by, 's1');
  assert.equal(att.taken_at, '2026-12-04T10:00:00Z');
});

test('attendanceFromScan defaults status to present', () => {
  const att = attendanceFromScan({ student_id: 's2', class_id: 'c2', teacher_id: 't2', taken_at: '2026-12-04T11:00:00Z' });
  assert.equal(att.status, 'present');
});

test('rosterAttendance builds batch attendance records for a class roster', () => {
  const recs = rosterAttendance(
    { class_id: 'c1', teacher_id: 't1', student_ids: ['s1', 's2', 's3'] },
    { status: 'present', teacher_id: 't1', recorded_by: 't1', taken_at: '2026-12-04T09:00:00Z' },
  );
  assert.equal(recs.length, 3);
  assert.deepEqual(recs.map((r) => r.student_id), ['s1', 's2', 's3']);
  for (const r of recs) {
    assert.equal(r.class_id, 'c1');
    assert.equal(r.status, 'present');
    assert.equal(r.teacher_id, 't1');
    assert.ok(r.taken_at);
  }
});

test('rosterAttendance builds zero records for an empty roster', () => {
  assert.deepEqual(rosterAttendance({ class_id: 'c1', teacher_id: 't1', student_ids: [] }, { status: 'present', teacher_id: 't1', taken_at: '2026-12-04T09:00:00Z' }), []);
});
