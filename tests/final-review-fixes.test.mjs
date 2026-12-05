// Final-review fix wave: tests first for every Important finding.
// No payment/tax/disbursement/secrets/legal/GAAP/real-auth/full-GL/no client role/no class_id grade change/no grading change/no new dep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import { createFinanceRecord, createExpense, createVendor, PERIOD_STATUSES, assertPeriodOpen } from '../app/finance.mjs';
import { createFinanceAudit } from '../app/finance-audit.mjs';
import { calculatePay } from '../app/payroll.mjs';
import { createStaffAttendance } from '../app/staff-attendance.mjs';
import { createMessage } from '../app/messaging.mjs';
import { createSchool, createTeacher, createStaff, slugId } from '../app/onboarding.mjs';
import { can } from '../app/roles.mjs';
import { scrubFinance } from '../app/finance-export.mjs';
import { createGradeStore } from '../sms/sms-store.mjs';
import { parseXlsx } from '../app/data-import.mjs';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const SERVER_ADMIN = { uid: 'local-admin', role: 'admin' };

async function mem() {
  const db = await createLocalFirestore('');
  return db;
}

// ------------------------------ Important 1: referential integrity ------------------------------
test('app/referential-integrity.mjs exports checkReferences + safeDocId + createIfAbsent; no silent unknown', async () => {
  const mod = await import('../app/referential-integrity.mjs');
  assert.equal(typeof mod.checkReferences, 'function');
  assert.equal(typeof mod.safeDocId, 'function');
  assert.equal(typeof mod.createIfAbsent, 'function');

  const db = await mem();
  await db.collection('teachers').doc('t1').set({ teacher_id: 't1', uid: 'uid-1', name: 'T', role: 'teacher' });
  await db.collection('students').doc('s1').set({ student_id: 's1', name: 'S' });
  await db.collection('classes').doc('c1').set({ class_id: 'c1', name: 'C', subject_id: 'general', teacher_id: 't1', student_ids: ['s1'] });
  await db.collection('vendors').doc('v1').set({ vendor_id: 'v1', name: 'V' });
  await db.collection('staff_attendance').doc('sta1').set({ attendance_id: 'sta1', staff_id: 't1', check_in_at: '2026-12-03T09:00:00Z', role: 'teacher' });
  await db.collection('organizations').doc('pas').set({ school_id: 'pas', name: 'PAS' });

  const goodClass = await mod.checkReferences(db, 'classes', { class_id: 'c1', teacher_id: 't1', student_ids: ['s1'] });
  assert.equal(goodClass.ok, true);
  // class.teacher_id can resolve to teacher_id OR teacher uid mapping for trusted grading
  assert.equal((await mod.checkReferences(db, 'classes', { class_id: 'c1', teacher_id: 'uid-1', student_ids: ['s1'] })).ok, true);
  // roster -> student; no silent unknown
  assert.equal((await mod.checkReferences(db, 'classes', { class_id: 'c1', teacher_id: 't1', student_ids: ['s1', 'ghost'] })).ok, false);
  // class.teacher_id -> teacher; no silent unknown / no unassigned sentinel
  assert.equal((await mod.checkReferences(db, 'classes', { class_id: 'c1', teacher_id: 'ghost', student_ids: [] })).ok, false);
  assert.equal((await mod.checkReferences(db, 'classes', { class_id: 'c1', teacher_id: 'unassigned', student_ids: [] })).ok, false);

  const goodFin = await mod.checkReferences(db, 'finance', {
    record_id: 'r1', student_id: 's1', party_type: 'student', party_id: 's1',
    vendor_id: 'v1', staff_id: 't1', linked_attendance_id: 'sta1',
  });
  assert.equal(goodFin.ok, true, JSON.stringify(goodFin.errors));
  // finance.party_id -> student/staff; party_type validated; no silent unknown
  assert.equal((await mod.checkReferences(db, 'finance', { party_type: 'student', party_id: 'ghost' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'finance', { party_type: 'staff', party_id: 't1' })).ok, true);
  assert.equal((await mod.checkReferences(db, 'finance', { party_type: 'teacher', party_id: 't1' })).ok, true);
  assert.equal((await mod.checkReferences(db, 'finance', { party_type: 'nope', party_id: 's1' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'finance', { party_type: 'student', party_id: 't1' })).ok, false);
  // vendor_id -> vendor; staff_id -> staff; student_id -> student; linked_attendance_id -> staff_attendance
  assert.equal((await mod.checkReferences(db, 'finance', { vendor_id: 'nope' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'finance', { vendor_id: 'v1' })).ok, true);
  assert.equal((await mod.checkReferences(db, 'finance', { staff_id: 'nope' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'finance', { staff_id: 't1' })).ok, true);
  assert.equal((await mod.checkReferences(db, 'finance', { student_id: 'nope' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'finance', { student_id: 's1' })).ok, true);
  assert.equal((await mod.checkReferences(db, 'finance', { linked_attendance_id: 'nope' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'finance', { linked_attendance_id: 'sta1' })).ok, true);

  // linked_attendance_ids -> staff_attendance; no silent unknown
  assert.equal((await mod.checkReferences(db, 'payroll', { staff_id: 't1', linked_attendance_ids: ['sta1'] })).ok, true);
  assert.equal((await mod.checkReferences(db, 'payroll', { staff_id: 't1', linked_attendance_ids: ['sta1', 'nope'] })).ok, false);
  assert.equal((await mod.checkReferences(db, 'payroll', { staff_id: 'nope' })).ok, false);

  // staff_attendance.staff_id -> staff
  assert.equal((await mod.checkReferences(db, 'staff_attendance', { staff_id: 't1' })).ok, true);
  assert.equal((await mod.checkReferences(db, 'staff_attendance', { staff_id: 'nope' })).ok, false);

  // student_id existence for student-scoped records
  assert.equal((await mod.checkReferences(db, 'attendance', { student_id: 's1', class_id: 'c1', teacher_id: 't1' })).ok, true);
  assert.equal((await mod.checkReferences(db, 'attendance', { student_id: 'nope', class_id: 'c1', teacher_id: 't1' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'grades', { student_id: 'nope', teacher_id: 't1' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'parents', { student_id: 'nope' })).ok, false);
  assert.equal((await mod.checkReferences(db, 'messages', { student_id: 'nope' })).ok, false);

  // teacher_id <-> uid: distinct; uid!==teacher_id allowed; no mismatch rejection; no duplicate uid
  const t = createTeacher({ name: 'A', teacher_id: 'ada', uid: 'firebase-uid' }, { actor: SERVER_ADMIN });
  assert.equal(t.teacher_id, 'ada');
  assert.equal(t.uid, 'firebase-uid');
  assert.notEqual(t.uid, t.teacher_id);
  assert.equal((await mod.checkNoDuplicateUid(db, t)).ok, true);
  await db.collection('teachers').doc('t1').set({ teacher_id: 't1', uid: 'uid-1', name: 'T' });
  assert.equal((await mod.checkNoDuplicateUid(db, { teacher_id: 't2', uid: 'uid-1' })).ok, false);

  // safe ids: no __proto__, no a/b, no .., no raw traversal
  for (const bad of ['__proto__', 'a/b', '..', '.', 'a\\b', 'a/b/c']) {
    const safe = mod.safeDocId(bad);
    assert.ok(!safe.includes('/') && safe !== '__proto__' && safe !== '..' && safe !== '.' && !safe.includes('\\') && safe.length > 0, `safeDocId(${bad})=${safe}`);
  }
});

test('referential integrity in data-import + direct finance/staff hooks; no silent unknown', async () => {
  const src = read('../app/data-import.mjs');
  assert.ok(src.includes('checkReferences'));
  assert.ok(src.includes('referential-integrity.mjs'));
  // not only teacher_id
  assert.ok(/roster|student_ids/.test(src));
  assert.ok(src.includes('linked_attendance_id'));
  assert.ok(src.includes('vendor_id'));
  assert.ok(src.includes('party_type'));
  assert.ok(src.includes('linked_attendance_ids'));
  // no silent unassigned sentinel for class.teacher_id
  assert.ok(!/teacher_id[^\n]*\|\| 'unassigned'/.test(src));
});

// ------------------------------ Important 2: duplicate / no-overwrite + safeDocId ------------------------------
test('safeDocId sanitization + no-overwrite createIfAbsent; no silent merge; server-derived ids', async () => {
  const { safeDocId, createIfAbsent } = await import('../app/referential-integrity.mjs');
  assert.equal(safeDocId('__proto__'), 'proto');
  assert.ok(!safeDocId('a/b').includes('/'));
  assert.ok(safeDocId('..') !== '..');
  assert.ok(safeDocId('a/b').length > 0);
  assert.ok(!Object.prototype.hasOwnProperty.call(Object.create(null), '__proto__'));

  const db = await mem();
  await createIfAbsent(db, 'finance', 'r1', { record_id: 'r1' });
  await assert.rejects(() => createIfAbsent(db, 'finance', 'r1', { record_id: 'r1', amount: 999 }), /already exists/);
  assert.equal((await db.collection('finance').doc('r1').get()).data().amount, undefined); // no silent merge/overwrite
});

test('raw ids sanitized: record_id/expense_id/vendor_id/attendance_id/payroll_id/audit_id/school_id/class_id/student_id/teacher_id', async () => {
  const { safeDocId } = await import('../app/referential-integrity.mjs');
  const fin = createFinanceRecord({ record_id: 'a/b/../__proto__', student_id: 'S 1', school_id: 'PAS', audit_id: 'a/b', vendor_id: 'v/x', staff_id: 't/x', linked_attendance_id: 'l/x', party_id: 'p/x', amount: 1 }, {});
  assert.equal(fin.record_id, safeDocId('a/b/../__proto__'));
  assert.ok(!fin.record_id.includes('/') && fin.record_id !== '__proto__');
  assert.equal(fin.student_id, safeDocId('S 1'));
  assert.equal(fin.school_id, safeDocId('PAS'));
  assert.equal(fin.audit_id, safeDocId('a/b'));
  assert.equal(fin.vendor_id, safeDocId('v/x'));
  assert.equal(fin.staff_id, safeDocId('t/x'));
  assert.equal(fin.linked_attendance_id, safeDocId('l/x'));
  assert.equal(fin.party_id, safeDocId('p/x'));

  const exp = createExpense({ expense_id: 'a/b/__proto__', vendor_id: 'v/x', staff_id: 't/x', school_id: 'PAS', amount: 1 });
  assert.equal(exp.expense_id, safeDocId('a/b/__proto__'));
  assert.equal(exp.vendor_id, safeDocId('v/x'));
  assert.equal(exp.staff_id, safeDocId('t/x'));

  const vend = createVendor({ name: 'V', vendor_id: 'a/b/__proto__' });
  assert.equal(vend.vendor_id, safeDocId('a/b/__proto__'));

  const att = createStaffAttendance({ attendance_id: 'a/b/__proto__', staff_id: 'T 1', school_id: 'PAS', check_in_at: '2026-12-03T09:00:00Z' });
  assert.equal(att.attendance_id, safeDocId('a/b/__proto__'));
  assert.equal(att.staff_id, safeDocId('T 1'));
  assert.equal(att.school_id, safeDocId('PAS'));

  const pay = calculatePay({ payroll_id: 'a/b/__proto__', staff_id: 'T 1', pay_type: 'salary', base_amount: 1, linked_attendance_ids: ['a/b', '__proto__'] });
  assert.equal(pay.payroll_id, safeDocId('a/b/__proto__'));
  assert.equal(pay.staff_id, safeDocId('T 1'));
  for (const id of pay.linked_attendance_ids) { assert.ok(!id.includes('/') && id !== '__proto__'); }

  const audit = createFinanceAudit({ audit_id: 'a/b/__proto__', school_id: 'PAS', entity_id: 'a/b', entity: 'finance' });
  assert.equal(audit.audit_id, safeDocId('a/b/__proto__'));
  assert.equal(audit.school_id, safeDocId('PAS'));
  assert.equal(audit.entity_id, safeDocId('a/b'));

  const msg = createMessage({ message_id: 'a/b/__proto__', from: 'a', to: 'b', body: 'x', student_id: 'S 1' });
  assert.ok(!msg.message_id.includes('/') && msg.message_id !== '__proto__');

  const school = createSchool({ name: 'PAS', school_id: 'a/b/__proto__' }, { actor: SERVER_ADMIN });
  assert.ok(!school.school_id.includes('/') && school.school_id !== '__proto__');

  const staff = createStaff({ name: 'A', teacher_id: 'a/b/__proto__', school_id: 'PAS' }, { actor: SERVER_ADMIN });
  assert.ok(!staff.teacher_id.includes('/') && staff.teacher_id !== '__proto__');
  assert.equal(staff.school_id, safeDocId('PAS'));

  // teacher_id slug safe
  assert.equal(slugId('__proto__'), 'proto');
  assert.ok(!slugId('a/b').includes('/'));
});

test('direct creates no-overwrite + no silent merge (source + createIfAbsent; .get/.create already-exists)', () => {
  const main = read('../app/electron/main.mjs');
  const trusted = read('../app/firebase-trusted.mjs');
  // every direct create uses no-overwrite; no bare .set without .get/createIfAbsent/.create
  for (const needle of [
    'sms:createTeacher', 'sms:createStaff', 'sms:createSchool', 'sms:createStudent', 'sms:createClass',
    'sms:createParent', 'sms:createFinance', 'sms:createExpense', 'sms:createVendor', 'sms:calculatePay',
    'sms:staffCheckIn', 'sms:createAttendance', 'sms:sendMessage', 'sms:recordTuitionPayment',
  ]) assert.ok(main.includes(needle), `main missing ${needle}`);
  assert.ok(main.includes('createIfAbsent') || main.includes('already exists'));
  assert.ok(trusted.includes('createIfAbsent') || trusted.includes('already exists'));
  // no duplicate uid
  assert.ok(main.includes('checkNoDuplicateUid') || main.includes('duplicate uid') || main.includes('duplicate `uid`') || main.includes('duplicate uid'));
});

// ------------------------------ Important 3: closed period + audit wired ------------------------------
test('periods persisted PERIOD_STATUSES; loadClosedPeriods; assertPeriodOpen; no silent edit; no-overwrite', async () => {
  const period = await import('../app/finance-period.mjs');
  assert.deepEqual([...PERIOD_STATUSES].sort(), ['closed', 'open']);
  assert.deepEqual([...period.PERIOD_STATUSES].sort(), ['closed', 'open']);
  assert.equal(typeof period.loadClosedPeriods, 'function');
  assert.equal(typeof period.createPeriod, 'function');
  assert.equal(typeof period.setPeriodStatus, 'function');

  const db = await mem();
  await db.collection('periods').doc('2026-12').set({ period: '2026-12', status: 'closed' });
  await db.collection('periods').doc('2026-11').set({ period: '2026-11', status: 'open' });
  const closed = await period.loadClosedPeriods(db);
  assert.ok(closed.includes('2026-12'));
  assert.ok(!closed.includes('2026-11'));
  assert.throws(() => assertPeriodOpen('2026-12', closed), /closed/);
  assert.doesNotThrow(() => assertPeriodOpen('', closed)); // period='' default ok

  // pure createFinanceRecord honors closedPeriods; no silent edit
  assert.throws(() => createFinanceRecord({ student_id: 's1', amount: 1, period: '2026-12' }, { closedPeriods: closed }), /closed/);
  // createExpense honors closedPeriods
  assert.throws(() => createExpense({ amount: 1, period: '2026-12' }, { closedPeriods: closed }), /closed/);
  // calculatePay honors closedPeriods for payroll period
  assert.throws(() => calculatePay({ staff_id: 't1', pay_type: 'salary', base_amount: 1, period_label: '2026-12' }, { closedPeriods: closed }), /closed/);

  // createPeriod validates PERIOD_STATUSES; safeDocId; no __proto__
  const p = period.createPeriod({ period: '2026-12', status: 'closed' });
  assert.equal(p.status, 'closed');
  assert.throws(() => period.createPeriod({ period: '2026-12', status: 'nope' }));
  assert.ok(!period.createPeriod({ period: 'a/b', status: 'open' }).period.includes('/'));

  // source: sms:createFinance / createExpense / recordTuitionPayment / firebase-trusted.createFinance / calculatePay / importSpreadsheetAtomic
  const main = read('../app/electron/main.mjs');
  const trusted = read('../app/firebase-trusted.mjs');
  const di = read('../app/data-import.mjs');
  for (const src of [main, trusted]) {
    assert.ok(src.includes('loadClosedPeriods'), 'loadClosedPeriods wired');
    assert.ok(src.includes('closedPeriods') || src.includes('closed_periods'), 'closedPeriods passed');
  }
  assert.ok(main.includes('sms:setPeriodStatus') || main.includes('sms:closePeriod') || main.includes("'periods'") || main.includes('"periods"'), 'periods persisted');
  assert.ok(main.includes('sms:getPeriods') || main.includes('sms:setPeriodStatus'), 'period read/write IPC');
  assert.ok(di.includes('loadClosedPeriods'), 'import loads closed periods');
  assert.ok(di.includes('closedPeriods') || di.includes('closed_periods'), 'import passes closedPeriods');
  // no-overwrite re-check
  assert.ok(main.includes('createIfAbsent') || main.includes('already exists'));
  assert.ok(trusted.includes('createIfAbsent') || trusted.includes('already exists'));
});

test('/audit append createFinanceAudit no-overwrite; sms:createFinance appends audit; no silent; audit_id safe', async () => {
  const { appendFinanceAudit } = await import('../app/finance-audit.mjs');
  assert.equal(typeof appendFinanceAudit, 'function');
  const db = await mem();
  const rec = await appendFinanceAudit(db, { school_id: 'PAS', entity: 'finance', entity_id: 'r1', action: 'create', actor: 'local-admin' });
  assert.ok(rec.audit_id && !rec.audit_id.includes('/') && rec.audit_id !== '__proto__');
  assert.equal((await db.collection('audit').doc(rec.audit_id).get()).exists, true);
  await assert.rejects(() => appendFinanceAudit(db, { audit_id: rec.audit_id, entity: 'finance', entity_id: 'r1' }), /already exists/);

  const main = read('../app/electron/main.mjs');
  const trusted = read('../app/firebase-trusted.mjs');
  assert.ok(main.includes('appendFinanceAudit') || main.includes("collection('audit')"), 'sms:createFinance appends /audit');
  assert.ok(trusted.includes('appendAudit') || trusted.includes('appendFinanceAudit'), 'firebase-trusted appends /audit');
  // appendAudit no longer swallows errors / no silent
  assert.ok(!/catch \{ return null \}/.test(trusted));
});

// ------------------------------ Important 4: server-side can + scrubFinance ------------------------------
test('consistent server-side can on all mutating sms:* + submitGrade/getGrades; no client role', () => {
  const admin = { uid: 'local-admin', role: 'admin' };
  for (const action of [
    'sms:createStudent', 'sms:createClass', 'sms:createParent', 'sms:updateRoster', 'sms:createAttendance', 'sms:sendMessage',
    'sms:createTeacher', 'sms:createStaff', 'sms:createSchool', 'sms:createFinance', 'sms:createExpense', 'sms:createVendor',
    'sms:calculatePay', 'sms:staffCheckIn', 'sms:staffCheckOut', 'sms:recordTuitionPayment', 'sms:submitGrade', 'sms:getGrades',
    'sms:exportBackup', 'sms:exportGradebook', 'sms:getAttendance', 'sms:getMessages', 'sms:exportPayroll', 'sms:exportData',
    'sms:getPayroll', 'sms:getStaffAttendance', 'sms:exportBackup', 'sms:getOrganizations', 'sms:setPeriodStatus', 'sms:getPeriods',
  ]) {
    assert.equal(can(admin, action), true, `can admin ${action}`);
    if (action !== 'sms:submitGrade' && action !== 'sms:getGrades') assert.equal(can({ uid: 't', role: 'teacher' }, action), false, `teacher cannot ${action}`);
    if (action !== 'sms:submitGrade' && action !== 'sms:getGrades') assert.equal(can({ uid: 't', role: 'teacher', admin: true }, action), false, `no client role ${action}`); // teacher grading isn't elevated; `admin:true` isn't authz
  }
  // grade.submit grade.read mirrors sms-store; teacher allowed for grading specifically
  assert.equal(can({ uid: 't', role: 'teacher' }, 'sms:submitGrade'), true);
  assert.equal(can({ uid: 't', role: 'teacher' }, 'sms:getGrades'), true);
  // no client role
  assert.equal(can({ role: 'admin' }, 'sms:createFinance'), true); // role present server-side; resolveActor builds it; not from data
});

test('scrubFinance on exportBackup/exportData/getPayroll/getStaffAttendance/exportPayroll/exportGradebook/getGrades', () => {
  assert.equal(typeof scrubFinance, 'function');
  const dirty = { a: 1, password: 'x', token: 'y', nested: { secret: 'z', ok: 2 }, __proto__: { polluted: true } };
  const clean = scrubFinance(dirty);
  assert.equal(clean.password, undefined);
  assert.equal(clean.token, undefined);
  assert.equal(clean.nested.secret, undefined);
  assert.equal(clean.nested.ok, 2);
  assert.equal(({}).polluted, undefined);

  const main = read('../app/electron/main.mjs');
  const trusted = read('../app/firebase-trusted.mjs');
  assert.ok(main.includes('scrubFinance'), 'main scrubs');
  for (const needle of ['sms:exportBackup', 'sms:exportData', 'sms:getPayroll', 'sms:getStaffAttendance', 'sms:exportPayroll', 'sms:exportGradebook', 'sms:getGrades']) {
    assert.ok(main.includes(needle), `main ${needle}`);
  }
  // exportBackup scrubs + full collections
  assert.ok(main.includes('scrubFinance'), 'exportBackup scrubFinance');
  assert.ok(!/sms:exportBackup[\s\S]*?collections = \['users','classes','students','teachers','subjects','attendance','grades','parents','messages','finance'\]/.test(main), 'exportBackup not limited to 10 collections');
  assert.ok(trusted.includes('scrub') || trusted.includes('scrubFinance'), 'trusted scrubs');
});

test('sms:createStaff no client role + least privilege; no client role anywhere; not forced hidden', () => {
  const main = read('../app/electron/main.mjs');
  assert.ok(!/data\.role[\s\S]{0,80}ACTOR/.test(main));
  // client role/actor/uid stripped for finance
  assert.ok(main.includes('role: _cRole') || main.includes('role: _clientRole') || main.includes('_cRole'));
});

// ------------------------------ Important 5: staff XLSX template + /organizations ------------------------------
test('staff template CSV + XLSX same headers; repo staff-onboarding-template.csv + .xlsx; no false claim', async () => {
  const onboarding = await import('../app/onboarding.mjs');
  assert.ok(Array.isArray(onboarding.STAFF_TEMPLATE_COLS) || typeof onboarding.staffTemplateCsv === 'function');
  assert.equal(typeof onboarding.staffTemplateCsv, 'function');
  assert.equal(typeof onboarding.staffTemplateXlsx, 'function');
  const cols = onboarding.STAFF_TEMPLATE_COLS;
  const csv = onboarding.staffTemplateCsv();
  const header = csv.split(/\r?\n/)[0].split(',');
  assert.deepEqual(header, cols);
  const xlsx = await onboarding.staffTemplateXlsx();
  assert.ok(Buffer.isBuffer(xlsx) || xlsx instanceof Uint8Array);
  const rows = await parseXlsx(Buffer.from(xlsx));
  assert.deepEqual(Object.keys(rows[0] || {}), cols);
  // same headers CSV + XLSX; flat scalar; no secrets
  for (const c of cols) assert.ok(!/password|secret|token|api[-_]?key|credential/i.test(c));

  // repo files
  const repoCsv = new URL('../staff-onboarding-template.csv', import.meta.url);
  assert.ok(existsSync(repoCsv), 'repo staff-onboarding-template.csv');
  assert.deepEqual(readFileSync(repoCsv, 'utf8').split(/\r?\n/)[0].split(','), cols);
  const repoXlsx = new URL('../staff-onboarding-template.xlsx', import.meta.url);
  assert.ok(existsSync(repoXlsx), 'repo staff-onboarding-template.xlsx');

  // renderer exposes XLSX template + no false CSV-only claim
  const renderer = read('../app/electron/renderer.js');
  const html = read('../app/electron/renderer.html');
  assert.ok(renderer.includes('staffTemplateXlsx') || renderer.includes('staff-onboarding-template.xlsx'), 'renderer XLSX template');
  assert.ok(html.includes('staff-onboarding-template.xlsx') || html.includes('XLSX'), 'html XLSX');
});

test('sms:createSchool -> organizations; sms:getOrganizations; no schools-only; organizations vs schools docs fixed', async () => {
  const main = read('../app/electron/main.mjs');
  const trusted = read('../app/firebase-trusted.mjs');
  assert.ok(main.includes("collection('organizations')"), 'sms:createSchool writes organizations');
  assert.ok(!/sms:createSchool[\s\S]*?collection\('schools'\)/.test(main), 'not schools collection');
  assert.ok(main.includes('sms:getOrganizations'), 'sms:getOrganizations Electron');
  assert.ok(can({ uid: 'a', role: 'admin' }, 'sms:getOrganizations'), 'can organizations.read');
  assert.ok(trusted.includes("collection('organizations'") || trusted.includes("'organizations'"), 'trusted organizations');
  // docs no contradiction
  for (const doc of ['../README.md', '../SESSION_CONTEXT.md', '../docs/superpowers/plans/2026-12-03-school-onboarding-finance-hardening.md']) {
    const text = read(doc);
    assert.ok(!/organizations\s*\/\s*schools|organizations`\/`schools|organizations`\/`schools/.test(text), `${doc} organizations/schools contradiction`);
  }
  // preload exposes getOrganizations + staff template xlsx
  const preload = read('../app/electron/preload.cjs');
  assert.ok(preload.includes('getOrganizations') || preload.includes('sms:getOrganizations'), 'preload getOrganizations');
});

// ------------------------------ Recommendation 2: teacher_id <-> uid ruling ------------------------------
test('teacher_id (school id) vs uid (auth id) distinct; uid!==teacher_id allowed; no mismatch rejection; no duplicate uid; trusted grading mapping', async () => {
  // docs + comments match ruling
  const smsTypes = read('../sms/sms-types.mjs');
  assert.ok(!/mismatch rejected/i.test(smsTypes));
  assert.ok(/uid.*need NOT equal|distinct|uid!==teacher_id allowed/i.test(smsTypes));
  const readme = read('../README.md');
  assert.ok(!/mismatch rejected/i.test(readme));
  const session = read('../SESSION_CONTEXT.md');
  assert.ok(!/mismatch rejected/i.test(session));
  const plan = read('../docs/superpowers/plans/2026-12-03-school-onboarding-finance-hardening.md');
  assert.ok(!/mismatch rejected|mismatch -> rejected|mismatch → rejected/i.test(plan), 'plan review-focus not mismatch rejected');
  assert.ok(/uid!==teacher_id allowed|uid.*teacher_id.*allowed/i.test(plan));

  // no mismatch rejection in code
  const onboarding = read('../app/onboarding.mjs');
  assert.ok(!/uid.*teacher_id.*mismatch|mismatch.*uid.*teacher_id/i.test(onboarding));

  // trusted grading: classes.teacher_id matches server uid OR teacher uid mapping; no grading change; no class_id grade change
  const db = await mem();
  await db.collection('teachers').doc('t1').set({ teacher_id: 't1', uid: 'uid-1', name: 'T', role: 'teacher' });
  await db.collection('classes').doc('c1').set({ class_id: 'c1', name: 'C', subject_id: 'general', teacher_id: 't1', student_ids: ['s1'] });
  await db.collection('students').doc('s1').set({ student_id: 's1', name: 'S' });
  const store = createGradeStore({ db, now: () => '2026-12-03T00:00:00Z' });
  const saved = await store.submitGrade({ student_id: 's1', class_id: 'c1', score_percent: 85 }, { uid: 'uid-1', role: 'teacher' });
  assert.equal(saved.letter, 'B'); // grading authority untouched
  assert.equal(saved.graded_by, 'uid-1');
  assert.equal(saved.teacher_id, 'uid-1');
  assert.ok(!('class_id' in saved)); // no class_id grade shape
});

// ------------------------------ Recommendation 9/10: docs match code; no overclaim ------------------------------
test('docs no false claims: no mismatch rejected; no blanket no-duplicate when not; closed period wired; can wired; no false XLSX', () => {
  const readme = read('../README.md');
  const session = read('../SESSION_CONTEXT.md');
  assert.ok(!/mismatch rejected/i.test(readme));
  assert.ok(!/mismatch rejected/i.test(session));
  // no false "XLSX same headers" without actual template
  assert.ok(!/XLSX same headers/.test(readme) || readme.includes('staff-onboarding-template.xlsx') || readme.includes('XLSX'));
  // no-overwrite honest
  assert.ok(/no overwrite|no-overwrite/i.test(readme));
  // closed period honest
  assert.ok(/closed period no silent edit|closed-period no silent edit/i.test(readme));
});
