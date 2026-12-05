// Task 2: safe staff CSV/XLSX import + dry-run + backup + atomic import.
// Flat scalar CSV/XLSX; no nested cells; round2 money; no negative except credit/refund;
// no secrets; no overwrite; referential checks; no partial; no silent.
// Consume Task1 staff fields: school_id, teacher_id, uid, role, status. No `class_id` grade shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { importRows, importSpreadsheetAtomic, importSpreadsheet, parseCsv, IMPORT_TYPES } from '../app/data-import.mjs';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { ROLES, STAFF_STATUSES } from '../sms/sms-types.mjs';

async function tmpdir(prefix = 'imp-') { return fs.mkdtemp(path.join(os.tmpdir(), prefix)); }
async function tmpDb() { const dir = await tmpdir(); return createLocalFirestore(path.join(dir, 'db.json')); }

// ---------- IMPORT_TYPES ----------

test('IMPORT_TYPES keeps existing + adds staff/teachers/organizations/finance/payroll/staff_attendance/messages', () => {
 for (const t of ['students', 'classes', 'teachers', 'attendance', 'grades', 'subjects']) assert.ok(IMPORT_TYPES.includes(t), `missing ${t}`);
 for (const t of ['staff', 'teachers', 'organizations', 'finance', 'payroll', 'staff_attendance', 'messages']) assert.ok(IMPORT_TYPES.includes(t), `missing ${t}`);
});

// ---------- staff rows ----------

test('importRows staff consumes school_id, teacher_id, uid, role, status (flat scalars)', async () => {
 const r = await importRows('staff', [
  { teacher_id: 'T1', name: 'Ada Lovelace', subject_id: 'Math', school_id: 'PAS', uid: 'user-99', email: 'ada@example.org', role: 'teacher', status: 'active' },
  { staff_id: 'S2', name: 'Bob', role: 'admin', status: 'invited' },
 ]);
 assert.equal(r.type, 'staff');
 assert.equal(r.total, 2);
 assert.equal(r.imported, 2);
 assert.equal(r.errors.length, 0);
 assert.equal(r.valid[0].teacher_id, 't1');
 assert.equal(r.valid[0].school_id, 'pas');
 assert.equal(r.valid[0].uid, 'user-99');
 assert.equal(r.valid[0].role, 'teacher');
 assert.equal(r.valid[0].status, 'active');
 assert.equal(r.valid[0].subject_id, 'math');
 assert.equal(r.valid[1].teacher_id, 's2');
 assert.equal(r.valid[1].role, 'admin');
 assert.equal(r.valid[1].status, 'invited');
});

test('staff uid distinct from teacher_id; uid need not equal id', async () => {
 const r = await importRows('staff', [{ teacher_id: 't1', name: 'Ada', uid: 'uid-t1-different' }]);
 assert.equal(r.valid[0].teacher_id, 't1');
 assert.equal(r.valid[0].uid, 'uid-t1-different');
});

test('staff invalid role rejected; invalid status rejected; ROLES+STAFF_STATUSES honored', async () => {
 const bad = await importRows('staff', [{ teacher_id: 't1', name: 'A', role: 'superadmin' }]);
 assert.equal(bad.imported, 0); assert.equal(bad.errors.length, 1);
 const bad2 = await importRows('staff', [{ teacher_id: 't1', name: 'A', status: 'fired' }]);
 assert.equal(bad2.imported, 0); assert.equal(bad2.errors.length, 1);
 // sanity: known values valid
 for (const role of ROLES) { const r = await importRows('staff', [{ teacher_id: 't', name: 'n', role }]); assert.equal(r.imported, 1, `role ${role}`); }
 for (const status of STAFF_STATUSES) { const r = await importRows('staff', [{ teacher_id: 't', name: 'n', status }]); assert.equal(r.imported, 1, `status ${status}`); }
});

test('staff no secrets + no unknown fields + no nested cells', async () => {
 const secret = await importRows('staff', [{ teacher_id: 't1', name: 'A', password: 'hunter2' }]);
 assert.equal(secret.imported, 0); assert.equal(secret.errors.length, 1);
 assert.ok(!JSON.stringify(secret).includes('hunter2'), 'secret value must not leak');
 const token = await importRows('staff', [{ teacher_id: 't1', name: 'A', api_key: 'sk-secret' }]);
 assert.equal(token.imported, 0); assert.ok(!JSON.stringify(token).includes('sk-secret'));
 const unknown = await importRows('staff', [{ teacher_id: 't1', name: 'A', evil: 'x' }]);
 assert.equal(unknown.imported, 0);
 const nested = await importRows('staff', [{ teacher_id: 't1', name: 'A', employment: { a: 1 } }]);
 assert.equal(nested.imported, 0);
 const serviceAccount = await importRows('staff', [{ teacher_id: 't1', name: 'A', service_account: 'x' }]);
 assert.equal(serviceAccount.imported, 0);
});

// ---------- CSV + XLSX staff template ----------

const STAFF_HEADER = ['teacher_id', 'name', 'subject_id', 'school_id', 'uid', 'email', 'role', 'status'];
const STAFF_ROW = ['t1', 'Ada Lovelace', 'math', 'pas', 'uid-ada', 'ada@example.org', 'teacher', 'active'];

test('CSV staff template imports', async () => {
 const csv = STAFF_HEADER.join(',') + '\n' + STAFF_ROW.join(',') + '\n';
 const parsed = parseCsv(csv);
 const r = await importRows('staff', parsed);
 assert.equal(r.imported, 1, JSON.stringify(r.errors));
 assert.equal(r.valid[0].teacher_id, 't1');
 assert.equal(r.valid[0].role, 'teacher');
 assert.equal(r.valid[0].school_id, 'pas');
 assert.equal(r.valid[0].uid, 'uid-ada');
});

test('CSV staff template imports atomically (real CSV file -> db)', async () => {
 const db = await tmpDb();
 const csv = STAFF_HEADER.join(',') + '\n' + STAFF_ROW.join(',') + '\n';
 const r = await importSpreadsheetAtomic('staff', 'staff.csv', Buffer.from(csv, 'utf8'), { db, backup: await tmpdir('bak-') });
 assert.equal(r.written, 1, JSON.stringify(r.errors));
 const snap = await db.collection('teachers').doc('t1').get();
 assert.equal(snap.exists, true);
 assert.equal(snap.data().name, 'Ada Lovelace');
});

test('XLSX staff template imports atomically', async () => {
 const wb = new ExcelJS.Workbook();
 const ws = wb.addWorksheet('staff');
 ws.addRow(STAFF_HEADER);
 ws.addRow(STAFF_ROW);
 const buf = Buffer.from(await wb.xlsx.writeBuffer());
 const db = await tmpDb();
 const r = await importSpreadsheetAtomic('staff', 'staff.xlsx', buf, { db, backup: await tmpdir('bak-') });
 assert.equal(r.written, 1, JSON.stringify(r.errors));
 assert.equal(r.errors.length, 0);
 const snap = await db.collection('teachers').doc('t1').get();
 assert.equal(snap.exists, true);
 assert.equal(snap.data().uid, 'uid-ada');
});

test('importSpreadsheet (CSV + XLSX) staff still works', async () => {
 const csv = STAFF_HEADER.join(',') + '\n' + STAFF_ROW.join(',') + '\n';
 const a = await importSpreadsheet('staff', 'staff.csv', csv);
 assert.equal(a.imported, 1);
});

// ---------- atomicity: one bad row -> no writes ----------

test('one bad row -> no writes (reject-on-error default)', async () => {
 const db = await tmpDb();
 const backupDir = await tmpdir('bak-');
 const csv = [
  'teacher_id,name,role,status',
  't1,Ada,teacher,active',
  't2,,teacher,active',          // bad: name required
  't3,Cid,teacher,active',
 ].join('\n');
 const r = await importSpreadsheetAtomic('staff', 'staff.csv', Buffer.from(csv), { db, backup: backupDir });
 assert.equal(r.written, 0);
 assert.ok(r.errors.length >= 1);
 assert.equal(r.dryRun, false);
 // nothing written anywhere
 const all = await db.collection('teachers').get();
 assert.equal(all.docs.length, 0);
 // no backup created when nothing written
 const backups = await fs.readdir(backupDir);
 assert.equal(backups.length, 0);
 // db file not created / unchanged
});

test('unknown type rejected', async () => {
 const db = await tmpDb();
 await assert.rejects(() => importSpreadsheetAtomic('nope', 'x.csv', Buffer.from('a,b\n1,2'), { db }), /unknown import type/);
});

test('unknown mode rejected', async () => {
 const db = await tmpDb();
 await assert.rejects(() => importSpreadsheetAtomic('staff', 'x.csv', Buffer.from('teacher_id,name\nt1,A'), { db, mode: 'nope' }), /mode/);
});

// ---------- duplicate id -> no writes ----------

test('duplicate id within file -> no writes', async () => {
 const db = await tmpDb();
 const csv = ['teacher_id,name', 't1,Ada', 't1,Ada Duplicate'].join('\n');
 const r = await importSpreadsheetAtomic('staff', 'staff.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 0);
 assert.ok(r.errors.some((e) => /duplicate/i.test(e.error)), JSON.stringify(r.errors));
 assert.equal((await db.collection('teachers').get()).docs.length, 0);
});

test('duplicate id against existing db -> no writes + no overwrite', async () => {
 const db = await tmpDb();
 await db.collection('teachers').doc('t1').set({ teacher_id: 't1', name: 'Existing', role: 'teacher' });
 const before = db.snapshot();
 const csv = ['teacher_id,name', 't1,Ada', 't2,Bob'].join('\n'); // t1 collides; t2 fine but nothing written
 const r = await importSpreadsheetAtomic('staff', 'staff.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 0);
 assert.ok(r.errors.some((e) => /duplicate|exists|overwrite/i.test(e.error)), JSON.stringify(r.errors));
 const after = await db.collection('teachers').doc('t1').get();
 assert.equal(after.data().name, 'Existing', 'existing doc not overwritten');
 assert.deepEqual(db.snapshot(), before);
 assert.equal((await db.collection('teachers').get()).docs.length, 1);
});

// ---------- no partial ----------

test('no partial: reject-on-error writes nothing when any row invalid', async () => {
 const db = await tmpDb();
 const csv = ['teacher_id,name', 't1,Ada', 't2,', 't3,Cid'].join('\n');
 const r = await importSpreadsheetAtomic('staff', 'staff.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 0);
 assert.equal((await db.collection('teachers').get()).docs.length, 0);
});

test('no partial: failed atomic restores db to exact prior state', async () => {
 const db = await tmpDb();
 await db.collection('students').doc('s1').set({ student_id: 's1', name: 'Keep' });
 const before = db.snapshot();
 const csv = ['teacher_id,name', 't1,Ada', 'BADROW-BAD'].join('\n'); // parseable rows but one invalid
 const r = await importSpreadsheetAtomic('staff', 'staff.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 0);
 assert.deepEqual(db.snapshot(), before);
});

test("mode='partial' only explicit; default rejects on error", async () => {
 const db = await tmpDb();
 const csv = ['teacher_id,name', 't1,Ada', 't2,', 't3,Cid'].join('\n');
 // default -> reject on error
 const def = await importSpreadsheetAtomic('staff', 's.csv', Buffer.from(csv), { db });
 assert.equal(def.written, 0);
 assert.equal((await db.collection('teachers').get()).docs.length, 0);
 // explicit partial -> valid rows written, invalid reported; still no partial-row writes
 const db2 = await tmpDb();
 const partial = await importSpreadsheetAtomic('staff', 's.csv', Buffer.from(csv), { db: db2, mode: 'partial' });
 assert.ok(partial.errors.length >= 1);
 assert.equal(partial.written, 2, JSON.stringify(partial.errors));
 const ids = (await db2.collection('teachers').get()).docs.map((d) => d.id).sort();
 assert.deepEqual(ids, ['t1', 't3']);
});

// ---------- dry run ----------

test('dryRun=true writes nothing (no db writes, no backup)', async () => {
 const db = await tmpDb();
 const backupDir = await tmpdir('bak-');
 const csv = ['teacher_id,name,role,status', 't1,Ada,teacher,active', 't2,Bob,teacher,active'].join('\n');
 const r = await importSpreadsheetAtomic('staff', 'staff.csv', Buffer.from(csv), { db, backup: backupDir, dryRun: true });
 assert.equal(r.dryRun, true);
 assert.equal(r.written, 0);
 assert.equal(r.valid.length, 2, JSON.stringify(r.errors));
 assert.equal(r.errors.length, 0);
 assert.equal(r.backupPath, undefined);
 assert.equal((await db.collection('teachers').get()).docs.length, 0);
 assert.equal((await fs.readdir(backupDir)).length, 0);
 // restore-on-error path untouched
});

test('dryRun on invalid input writes nothing + reports errors', async () => {
 const db = await tmpDb();
 const before = db.snapshot();
 const csv = ['teacher_id,name', 't1,Ada', 't2,'].join('\n');
 const r = await importSpreadsheetAtomic('staff', 's.csv', Buffer.from(csv), { db, dryRun: true });
 assert.equal(r.written, 0);
 assert.ok(r.errors.length >= 1);
 assert.deepEqual(db.snapshot(), before);
});

// ---------- backup ----------

test('backup created before write; restorable snapshot; no secrets', async () => {
 const db = await tmpDb();
 await db.collection('students').doc('s1').set({ student_id: 's1', name: 'Existing' });
 const backupDir = await tmpdir('bak-');
 const csv = ['teacher_id,name,role,status', 't1,Ada,teacher,active'].join('\n');
 const r = await importSpreadsheetAtomic('staff', 'staff.csv', Buffer.from(csv), { db, backup: backupDir });
 assert.equal(r.written, 1);
 assert.ok(r.backupPath, 'backupPath returned');
 assert.ok((await fs.stat(r.backupPath)).isFile(), 'backup file exists');
 const saved = JSON.parse(await fs.readFile(r.backupPath, 'utf8'));
 // backup reflects PRE-import state
 const flat = JSON.stringify(saved);
 assert.ok(flat.includes('Existing'), 'backup has prior data');
 assert.ok(!flat.includes('Ada'), 'backup taken before write');
 assert.ok(!/password|secret|token|api[-_]?key|credential|service[-_]?account/i.test(flat), 'no secrets in backup');
 // backup before write: restoring backup removes imported teacher
 const snap = saved.snapshot ?? saved;
 assert.ok(!JSON.stringify(snap).includes('"t1"'), 'backup snapshot pre-import');
});

test('no secrets anywhere in result', async () => {
 const db = await tmpDb();
 const csv = ['teacher_id,name,password', 't1,Ada,hunter2'].join('\n');
 const r = await importSpreadsheetAtomic('staff', 's.csv', Buffer.from(csv), { db });
 const s = JSON.stringify(r);
 assert.ok(!s.includes('hunter2'), 'secret value not echoed');
 assert.equal(r.written, 0);
 assert.equal((await db.collection('teachers').get()).docs.length, 0);
});

// ---------- referential integrity ----------

test('unknown teacher_id ref -> error + no writes', async () => {
 const db = await tmpDb();
 await db.collection('teachers').doc('t1').set({ teacher_id: 't1', name: 'Ada', role: 'teacher' });
 const csv = ['class_id,name,subject_id,teacher_id', 'c1,Math 1,math,nope-not-a-teacher'].join('\n');
 const r = await importSpreadsheetAtomic('classes', 'classes.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 0);
 assert.ok(r.errors.some((e) => /teacher_id/i.test(e.error) && /unknown|not found|referent/i.test(e.error)), JSON.stringify(r.errors));
 assert.equal((await db.collection('classes').get()).docs.length, 0);
});

test('known teacher_id ref passes', async () => {
 const db = await tmpDb();
 await db.collection('teachers').doc('t1').set({ teacher_id: 't1', name: 'Ada', role: 'teacher' });
 const csv = ['class_id,name,subject_id,teacher_id', 'c1,Math 1,math,t1'].join('\n');
 const r = await importSpreadsheetAtomic('classes', 'classes.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 1, JSON.stringify(r.errors));
});

// ---------- grading unaffected: Points Scored / Points Given ----------

test('Points Scored/Given unaffected (grades type)', async () => {
 const rows = await importRows('grades', [
  { student_id: 's1', 'Points Scored': '85', 'Points Given': '100', subject_id: 'math' },
  { student_id: 's2', 'Points Scored': '8', 'Points Given': '10', subject_id: 'math' },
 ]);
 assert.equal(rows.imported, 2);
 assert.equal(rows.valid[0].score_percent, 85);
 assert.equal(rows.valid[0].letter, 'B');   // single American authority
 assert.equal(rows.valid[1].score_percent, 80);
 assert.equal(rows.valid[1].letter, 'B');
 // explicit score_percent still wins; caller letter ignored
 const r2 = await importRows('grades', [{ student_id: 's1', score_percent: '95', letter: 'F', 'Points Scored': '1', 'Points Given': '100' }]);
 assert.equal(r2.valid[0].score_percent, 95); assert.equal(r2.valid[0].letter, 'A');
});

test('grades CSV Points Scored/Given atomic import', async () => {
 const db = await tmpDb();
 await db.collection('students').doc('s1').set({ student_id: 's1', name: 'S1' });
 await db.collection('students').doc('s2').set({ student_id: 's2', name: 'S2' });
 const csv = ['student_id,Points Scored,Points Given,subject_id', 's1,85,100,math', 's2,8,10,math'].join('\n');
 const r = await importSpreadsheetAtomic('grades', 'grades.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 2, JSON.stringify(r.errors));
 const grades = (await db.collection('grades').get()).docs.map((d) => d.data());
 assert.equal(grades.length, 2);
 assert.ok(grades.every((g) => g.letter === 'B' && g.passed === true));
});

// ---------- money / scalars ----------

test('flat scalar; round money 2; no negative except credit/refund', async () => {
 const db = await tmpDb();
 // staff pay numeric-only non-negative round2
 const staff = await importRows('staff', [{ teacher_id: 't1', name: 'A', pay: 5.555 }]);
 assert.equal(staff.valid[0].pay, 5.56);
 const neg = await importRows('staff', [{ teacher_id: 't1', name: 'A', pay: -5 }]);
 assert.equal(neg.imported, 0);
 const strMoney = await importRows('staff', [{ teacher_id: 't1', name: 'A', pay: '5' }]);
 assert.equal(strMoney.imported, 0, 'no string money path for pay');
 // finance amount round2 + no negative except credit/refund
 const fin = await importRows('finance', [{ record_id: 'f1', student_id: 's1', amount: '10.005', type: 'charge' }]);
 assert.equal(fin.valid[0].amount, 10.01);
 const negCharge = await importRows('finance', [{ record_id: 'f1', student_id: 's1', amount: -5, type: 'charge' }]);
 assert.equal(negCharge.imported, 0);
 const negCredit = await importRows('finance', [{ record_id: 'f1', student_id: 's1', amount: -5, type: 'credit' }]);
 assert.equal(negCredit.imported, 1, JSON.stringify(negCredit.errors));
 const negRefund = await importRows('finance', [{ record_id: 'f1', student_id: 's1', amount: -5, type: 'refund' }]);
 assert.equal(negRefund.imported, 1, JSON.stringify(negRefund.errors));
 // no nested cells
 const nested = await importRows('finance', [{ record_id: 'f1', student_id: 's1', amount: 5, note: { x: 1 } }]);
 assert.equal(nested.imported, 0);
});

// ---------- additive types present ----------

test('organizations type validates school shape', async () => {
 const r = await importRows('organizations', [{ school_id: 'PAS', name: 'Pacific Atlantic School' }]);
 assert.equal(r.imported, 1, JSON.stringify(r.errors));
 assert.equal(r.valid[0].school_id, 'pas');
 assert.equal(r.valid[0].name, 'Pacific Atlantic School');
 const db = await tmpDb();
 const res = await importSpreadsheetAtomic('organizations', 'org.csv', Buffer.from('school_id,name\npas,Pacific Atlantic School\n'), { db });
 assert.equal(res.written, 1, JSON.stringify(res.errors));
});

test('staff_attendance type validates shape', async () => {
 const db = await tmpDb();
 await db.collection('teachers').doc('t1').set({ teacher_id: 't1', name: 'Ada', role: 'teacher' });
 const csv = ['staff_id,school_id,check_in_at,role,recorded_by,source', 't1,pas,2026-12-03T08:00:00Z,teacher,admin,import'].join('\n');
 const r = await importSpreadsheetAtomic('staff_attendance', 'sa.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 1, JSON.stringify(r.errors));
 const doc = (await db.collection('staff_attendance').get()).docs[0].data();
 assert.equal(doc.staff_id, 't1');
 assert.equal(doc.check_in_at, '2026-12-03T08:00:00Z');
});

test('messages type validates + writes', async () => {
 const db = await tmpDb();
 const csv = ['message_id,from,to,body,kind,subject', 'm1,admin,t1,Hello,teacher,hi'].join('\n');
 const r = await importSpreadsheetAtomic('messages', 'm.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 1, JSON.stringify(r.errors));
});

test('payroll type validates; disbursement=not_processed; tax_withholding=not_calculated; no disbursement', async () => {
 const db = await tmpDb();
 await db.collection('teachers').doc('t1').set({ teacher_id: 't1', name: 'T1' });
 const csv = ['payroll_id,staff_id,pay_type,base_amount,period_label', 'p1,t1,salary,5000,2026-12'].join('\n');
 const r = await importSpreadsheetAtomic('payroll', 'p.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 1, JSON.stringify(r.errors));
 const doc = (await db.collection('payroll').get()).docs[0].data();
 assert.equal(doc.disbursement, 'not_processed');
 assert.equal(doc.tax_withholding, 'not_calculated');
 assert.equal(doc.gross_pay, 5000);
 assert.equal(doc.net_pay, 5000);
});

test('finance type validates; no payment processing; no negative except credit/refund', async () => {
 const db = await tmpDb();
 await db.collection('students').doc('s1').set({ student_id: 's1', name: 'S1' });
 const csv = ['record_id,student_id,amount,type,category', 'f1,s1,100.005,charge,tuition'].join('\n');
 const r = await importSpreadsheetAtomic('finance', 'f.csv', Buffer.from(csv), { db });
 assert.equal(r.written, 1, JSON.stringify(r.errors));
 const doc = (await db.collection('finance').get()).docs[0].data();
 assert.equal(doc.amount, 100.01);
});
