// Task 4 — staff attendance (check-in/out; hours; per-staff totals).
// additive; flat scalar; no secrets; NO pay change; NO payment; NO disbursement; NO tax;
// NO real-auth claim; recorded_by server-side; role validated; school_id slug (Task1); NOT class_id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStaffAttendance, checkIn, checkOut, hoursWorked, staffHours } from '../app/staff-attendance.mjs';

const IN = '2026-12-03T09:00:00.000Z';
const OUT = '2026-12-03T17:00:00.000Z'; // exactly 8h

test('createStaffAttendance: validated flat scalar staff_attendance; no pay; no payment; no secrets', () => {
  const r = createStaffAttendance({ staff_id: 'T One', school_id: 'Pacific Atlantic', check_in_at: IN, check_out_at: OUT, role: 'teacher', recorded_by: 'local-admin', source: 'manual' });
  assert.equal(r.staff_id, 't-one'); // slug
  assert.equal(r.school_id, 'pacific-atlantic'); // Task1 school slug
  assert.equal(r.check_in_at, IN);
  assert.equal(r.check_out_at, OUT);
  assert.equal(r.role, 'teacher');
  assert.equal(r.recorded_by, 'local-admin'); // server-side
  assert.equal(r.source, 'manual');
  assert.ok(r.attendance_id); // generated id
  // no pay change; no payment/tax fields
  for (const k of ['pay', 'base_amount', 'hours_rate', 'payment', 'disbursement', 'tax_withholding', 'amount', 'class_id']) assert.ok(!(k in r), k);
  // safe defaults
  const d = createStaffAttendance({ staff_id: 'x', check_in_at: IN });
  assert.equal(d.school_id, ''); assert.equal(d.role, 'teacher'); assert.equal(d.recorded_by, 'local-admin');
});

test('createStaffAttendance rejects missing staff_id; invalid check_in_at; check_out before check_in; invalid role; secrets; unknown; nested', () => {
  assert.throws(() => createStaffAttendance({ check_in_at: IN }), /staff_id/);
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: 'not-a-date' }), /check_in_at/);
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: OUT, check_out_at: IN }), /check_out_at|before/);
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: IN, check_out_at: 'nope' }), /check_out_at/);
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: IN, role: 'superuser' }), /role/);
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: IN, password: 'x' }), /secret/i);
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: IN, api_key: 'x' }), /secret/i);
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: IN, nope: 'x' }), /unknown field/i);
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: IN, school_id: { a: 1 } }), /flat scalar/i); // no nested cells
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: IN, class_id: 'g1' }), /unknown field|class_id/i); // no class_id grade
});

test('check-in/out', () => {
  // check-in: open record (no check_out_at yet); server-side recorded_by; school slug; check_in timestamp
  const rec = checkIn('t1', { school_id: 'Pacific Atlantic', role: 'teacher', check_in_at: IN, recorded_by: 'local-admin', source: 'app' });
  assert.equal(rec.staff_id, 't1');
  assert.equal(rec.school_id, 'pacific-atlantic');
  assert.equal(rec.check_in_at, IN);
  assert.ok(rec.check_out_at == null || !('check_out_at' in rec) || rec.check_out_at === ''); // still open
  assert.ok(rec.attendance_id);
  // check-out: closes the SAME record; 8h worked; order validated
  const closed = checkOut(rec, OUT);
  assert.equal(closed.check_in_at, IN);
  assert.equal(closed.check_out_at, OUT);
  assert.equal(closed.attendance_id, rec.attendance_id); // same record updated, not a new one
  assert.equal(closed.staff_id, 't1');
  assert.equal(hoursWorked(closed), 8);
  // check-out cannot precede check-in; cannot double close before in; no negative hours
  assert.throws(() => checkOut(rec, '2026-12-03T08:00:00.000Z'), /check_out_at|before/);
  assert.throws(() => checkOut(rec, 'not-a-date'), /check_out_at/);
  // checkIn also accepts a single flat object
  const rec2 = checkIn({ staff_id: 't2', check_in_at: IN, school_id: 's' });
  assert.equal(rec2.staff_id, 't2'); assert.equal(rec2.school_id, 's');
});

test('hours', () => {
  // hoursWorked: exact; rounded to 2; minutes; open record -> 0; no negative
  assert.equal(hoursWorked({ check_in_at: IN, check_out_at: OUT }), 8);
  assert.equal(hoursWorked({ check_in_at: '2026-12-03T09:00:00Z', check_out_at: '2026-12-03T09:30:00Z' }), 0.5);
  assert.equal(hoursWorked({ check_in_at: '2026-12-03T09:00:00Z', check_out_at: '2026-12-03T10:00:01Z' }), 1); // round2 -> 1.00
  assert.equal(hoursWorked({ check_in_at: '2026-12-03T09:00:00Z', check_out_at: '2026-12-03T09:15:00Z' }), 0.25);
  assert.equal(hoursWorked({ check_in_at: IN }), 0); // not checked out yet -> 0 hours
  assert.equal(hoursWorked({ check_in_at: IN, check_out_at: null }), 0);
  assert.equal(hoursWorked({}), 0);
  assert.throws(() => hoursWorked({ check_in_at: OUT, check_out_at: IN }), /check_out_at|before/); // no negative hours
  // staffHours total across records for one staff; filters staff + school + period; no double count
  const list = [
    { attendance_id: 'a1', staff_id: 't1', school_id: 's1', check_in_at: '2026-12-01T09:00:00Z', check_out_at: '2026-12-01T17:00:00Z' }, // 8
    { attendance_id: 'a2', staff_id: 't1', school_id: 's1', check_in_at: '2026-12-02T09:00:00Z', check_out_at: '2026-12-02T13:00:00Z' }, // 4
    { attendance_id: 'a3', staff_id: 't2', school_id: 's1', check_in_at: '2026-12-02T09:00:00Z', check_out_at: '2026-12-02T17:00:00Z' }, // other staff 8
    { attendance_id: 'a4', staff_id: 't1', school_id: 's2', check_in_at: '2026-12-03T09:00:00Z', check_out_at: '2026-12-03T17:00:00Z' }, // other school 8
    { attendance_id: 'a5', staff_id: 't1', school_id: 's1', check_in_at: '2026-12-03T09:00:00Z' }, // open -> 0
  ];
  assert.equal(staffHours(list, { staff_id: 't1', school_id: 's1' }), 12);
  assert.equal(staffHours(list, { staff_id: 't1', school_id: 's1', period_start: '2026-12-02', period_end: '2026-12-02T23:59:59Z' }), 4);
  assert.equal(staffHours(list, 't1'), 20); // string staff_id shortcut; school not filtered; open contributes 0
  assert.equal(staffHours(list, { staff_id: 't1', school_id: 's1', period_start: '2026-12-01', period_end: '2026-12-31' }), 12);
  assert.equal(staffHours([]), 0);
  assert.equal(staffHours(list, { staff_id: 'nobody' }), 0);
});

test('no payment', () => {
  const r = checkIn('t1', { check_in_at: IN });
  for (const k of ['payment', 'disbursement', 'tax_withholding', 'pay', 'amount', 'paid']) assert.ok(!(k in r), k);
  // no secret fields accepted
  assert.throws(() => createStaffAttendance({ staff_id: 'x', check_in_at: IN, token: 't' }), /secret/i);
});

// ===================== Fix round 1: no double count on hours =====================
test('no double count: duplicate attendance_id/id rows counted once', () => {
  const rec = { attendance_id: 'a1', staff_id: 't1', check_in_at: '2026-12-01T09:00:00Z', check_out_at: '2026-12-01T17:00:00Z' }; // 8h
  // exact duplicate object
  assert.equal(staffHours([rec, { ...rec }]), 8); // NOT 16
  // same attendance_id, repeated
  assert.equal(staffHours([rec, rec, rec]), 8);
  // same id via `id` key (firestore doc id)
  assert.equal(staffHours([rec, { id: 'a1', staff_id: 't1', check_in_at: '2026-12-01T09:00:00Z', check_out_at: '2026-12-01T17:00:00Z' }]), 8);
  // `attendance_id` wins over `id`; two DIFFERENT ids both counted once each (not collapsed)
  const other = { attendance_id: 'a2', staff_id: 't1', check_in_at: '2026-12-02T09:00:00Z', check_out_at: '2026-12-02T13:00:00Z' }; // 4h
  assert.equal(staffHours([rec, { ...rec }, other, { ...other }]), 12); // 8 + 4
  // no double count through pure hoursWorked-sum preserved; open duplicate contributes 0
  assert.equal(staffHours([rec, { ...rec, check_out_at: null }]), 8);
});
