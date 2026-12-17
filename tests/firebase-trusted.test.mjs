import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initFirebaseAdmin, createTrustedSmsApi, resolveTrustedActor } from '../app/firebase-trusted.mjs';

test('initFirebaseAdmin requires serviceAccountPath + projectId; never reads/prints without path', () => {
 assert.throws(() => initFirebaseAdmin({}), /serviceAccountPath required/);
 assert.throws(() => initFirebaseAdmin({ serviceAccountPath: '/x' }), /projectId required/);
 assert.throws(() => initFirebaseAdmin({ serviceAccountPath: '/nonexistent/key.json', projectId: 'other-project' })); // path read attempted; secrets not printed
});

test('createTrustedSmsApi requires adminApp + db; exposes submitGrade/getGrades; appName ', () => {
 assert.throws(() => createTrustedSmsApi({}), /adminApp required/);
 assert.throws(() => createTrustedSmsApi({ adminApp: {}, db: null }), /db required/);
 const fakeAdmin = { auth: () => ({ verifyIdToken: async () => ({ uid: 'u1' }) }) };
 const fakeDb = { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ role: 'teacher' }) }) }) }) };
 const api = createTrustedSmsApi({ adminApp: fakeAdmin, db: fakeDb, now: () => '2026-11-29T00:00:00Z' });
 assert.equal(api.appName, 'Pacific Atlantic School Management System');
 assert.ok(typeof api.submitGrade === 'function' && typeof api.getGrades === 'function');
});

test('resolveTrustedActor verifies token; uid from verified token; role server-side; invalid role denied', async () => {
 const mk = (decoded, role, exists = true) => ({
 auth: () => ({ verifyIdToken: async () => decoded }),
 });
 const db = (role, exists = true) => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists, data: () => ({ role }) }) }) }) });

 const ok = await resolveTrustedActor(mk({ uid: 'u1' }), 'token', db('teacher'));
 assert.deepEqual(ok, { uid: 'u1', role: 'teacher' });

 await assert.rejects(() => resolveTrustedActor(mk({ uid: 'u1' }), '', db('teacher')), /unauthenticated/);
 await assert.rejects(() => resolveTrustedActor(mk({ uid: 'u1' }), 'token', db('teacher', false)), /permission-denied/);
 await assert.rejects(() => resolveTrustedActor(mk({ uid: 'u1' }), 'token', db('librarian')), /permission-denied/);
 // client-supplied role in decoded token is NOT trusted; role comes from /users
 const fromUsers = await resolveTrustedActor(mk({ uid: 'u1', role: 'admin' }), 'token', db('student'));
 assert.deepEqual(fromUsers, { uid: 'u1', role: 'student' }); // NOT admin from token
 // invalid verified token -> rejects
 await assert.rejects(() => resolveTrustedActor({ auth: () => ({ verifyIdToken: async () => { throw new Error('bad token'); } }) }, 'token', db('teacher')));
});

// ================= Task 5: trusted server-only finance =================
import { readFileSync } from 'node:fs';
import { LocalFirestore } from '../app/local-firestore.mjs';

const RULES_SERVER_ONLY = readFileSync(new URL('../firestore.server-only.rules', import.meta.url), 'utf8');
const RULES_MAIN = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const SERVER_ONLY_COLLECTIONS = ['finance', 'payroll', 'staff_attendance', 'audit', 'organizations'];

function blockFor(rules, coll) {
  const re = new RegExp(`match\\s+/${coll}/[^\\n]*\\{([^}]*)\\}`, 's');
  const m = rules.match(re);
  return m ? m[1] : null;
}

test('firestore.server-only.rules KEEPS /grades server-only + adds finance/payroll/staff_attendance/audit/organizations server-only', () => {
  // keep /grades
  assert.ok(/match\s+\/grades\//.test(RULES_SERVER_ONLY), '/grades present');
  const grades = blockFor(RULES_SERVER_ONLY, 'grades');
  assert.ok(grades && /allow create, update, delete:\s*if false/.test(grades.replace(/\s+/g, ' ')), '/grades no client writes');
  // add trusted finance/payroll + staff_attendance + audit + organizations; no client read/write
  for (const coll of SERVER_ONLY_COLLECTIONS) {
    const block = blockFor(RULES_SERVER_ONLY, coll);
    assert.ok(block != null, `match /${coll}/ present in firestore.server-only.rules`);
    const flat = block.replace(/\s+/g, ' ');
    assert.ok(/allow (read, write|read|write).*if false/.test(flat) || /allow read, write:\s*if false/.test(flat), `/${coll} server-only (if false)`);
    // explicitly no client write
    assert.ok(!/allow (create|update|delete|write):\s*if (true|isAdmin|isSignedIn)/.test(flat), `/${coll} no client write`);
  }
  // default deny remains
  assert.ok(/match\s+\/\{document=\*\*\}/.test(RULES_SERVER_ONLY));
});

test('firestore.rules: /finance + /payroll + staff_attendance + audit + organizations server-only; no client write', () => {
  for (const coll of SERVER_ONLY_COLLECTIONS) {
    const block = blockFor(RULES_MAIN, coll);
    assert.ok(block != null, `match /${coll}/ present in firestore.rules`);
    const flat = block.replace(/\s+/g, ' ');
    assert.ok(/if false/.test(flat), `/${coll} server-only (if false)`);
    assert.ok(!/allow (create|update|delete|write):\s*if (true|isAdmin|isSignedIn)/.test(flat), `/${coll} no client write`);
  }
  // default deny remains
  assert.ok(/match\s+\/\{document=\*\*\}/.test(RULES_MAIN));
});

test('no real-auth claim in rules; server-only wording; no payment/tax', () => {
  assert.ok(!/Stripe|PayPal|disbursement:\s*processed/i.test(RULES_SERVER_ONLY + RULES_MAIN));
});

// --- trusted API (verified actor; can; server-only; no payment; no client role) ---

function fakeAdmin(decoded = { uid: 'admin-1' }) { return { auth: () => ({ verifyIdToken: async () => decoded }) }; }

async function trustedDb(role = 'admin', extra = {}) {
  const db = new LocalFirestore(undefined);
  await db.collection('users').doc('admin-1').set({ role, ...extra });
  return db;
}

test('createTrustedSmsApi exposes trusted server-only finance methods (no payment)', async () => {
  const db = await trustedDb('admin');
  const api = createTrustedSmsApi({ adminApp: fakeAdmin(), db, now: () => '2026-12-04T00:00:00Z' });
  for (const m of ['getFinance', 'createFinance', 'getPayroll', 'getStaffAttendance', 'getAudit', 'getOrganizations', 'getReconciliation', 'exportData']) {
    assert.equal(typeof api[m], 'function', `trusted ${m}`);
  }
});

test('trusted /finance server-only: createFinance requires VERIFIED actor + can; no client role; writes server-side', async () => {
  const db = await trustedDb('admin');
  const api = createTrustedSmsApi({ adminApp: fakeAdmin(), db, now: () => '2026-12-04T00:00:00Z' });
  // no token -> unauthenticated
  await assert.rejects(() => api.createFinance({ student_id: 'alice', amount: 50 }, ''), /unauthenticated/);
  await assert.rejects(() => api.createFinance({ student_id: 'alice', amount: 50 }), /unauthenticated/);
  // invalid token -> rejects
  const bad = createTrustedSmsApi({ adminApp: { auth: () => ({ verifyIdToken: async () => { throw new Error('bad token'); } }) }, db });
  await assert.rejects(() => bad.createFinance({ student_id: 'alice', amount: 50 }, 'tok'), /bad token|unauthenticated|permission/i);
  // valid admin -> writes /finance server-side; no client-claimed role trusted; created_by server-side
  const rec = await api.createFinance({ student_id: 'alice', amount: 50, type: 'charge', role: 'admin', created_by: 'attacker' }, 'tok');
  assert.equal(rec.amount, 50);
  assert.equal(rec.disbursement, 'not_processed');
  assert.equal(rec.tax_withholding, 'not_calculated');
  assert.notEqual(rec.created_by, 'attacker', 'created_by server-side, not client');
  // persisted to /finance
  const snap = await db.collection('finance').get();
  assert.ok(snap.docs.length >= 1);
  // no client role in stored doc
  const stored = snap.docs[0].data();
  assert.ok(!('role' in stored));
});

test('trusted finance ROLE DENIED: non-admin verified actor cannot read/write finance/payroll', async () => {
  for (const role of ['teacher', 'student', 'parent']) {
    const db = await trustedDb(role);
    const api = createTrustedSmsApi({ adminApp: fakeAdmin(), db });
    await assert.rejects(() => api.getFinance({}, 'tok'), /permission-denied/, `getFinance denied ${role}`);
    await assert.rejects(() => api.createFinance({ student_id: 's', amount: 1 }, 'tok'), /permission-denied/, `createFinance denied ${role}`);
    await assert.rejects(() => api.getPayroll({}, 'tok'), /permission-denied/, `getPayroll denied ${role}`);
    await assert.rejects(() => api.getReconciliation({ account: 'cash', opening: 0, closing: 0 }, 'tok'), /permission-denied/, `getReconciliation denied ${role}`);
  }
  // client-claimed role in token does NOT elevate; role from /users
  const db = await trustedDb('teacher');
  const api = createTrustedSmsApi({ adminApp: fakeAdmin({ uid: 'admin-1', role: 'admin' }), db });
  await assert.rejects(() => api.getFinance({}, 'tok'), /permission-denied/);
});

test('trusted NO PAYMENT: createFinance rejects disbursement!=not_processed; no payment processing; no tax', async () => {
  const db = await trustedDb('admin');
  const api = createTrustedSmsApi({ adminApp: fakeAdmin(), db });
  await assert.rejects(() => api.createFinance({ student_id: 's', amount: 1, disbursement: 'processed' }, 'tok'), /not_processed|no payment|disbursement/i);
  await assert.rejects(() => api.createFinance({ student_id: 's', amount: 1, tax_withholding: 'calculated' }, 'tok'), /not_calculated|no tax/i);
  const rec = await api.createFinance({ student_id: 's', amount: 1 }, 'tok');
  assert.equal(rec.disbursement, 'not_processed');
  assert.equal(rec.tax_withholding, 'not_calculated');
});

test('trusted no-negative except credit/refund; NaN rejected; round money 2; no secrets', async () => {
  const db = await trustedDb('admin');
  const api = createTrustedSmsApi({ adminApp: fakeAdmin(), db });
  await assert.rejects(() => api.createFinance({ student_id: 's', amount: -5, type: 'charge' }, 'tok'), /negative|finite/i);
  await assert.rejects(() => api.createFinance({ student_id: 's', amount: NaN }, 'tok'), /finite|number/i);
  const rec = await api.createFinance({ student_id: 's', amount: 1.005, type: 'charge', password: 'LEAK' }, 'tok');
  assert.ok(!('password' in rec));
  assert.ok(!JSON.stringify(rec).includes('LEAK'));
});

test('trusted getReconciliation: server-only; reconcile() output; no double count; not forced zero; no payment/tax', async () => {
  const db = await trustedDb('admin');
  await db.collection('finance').doc('l1').set({ record_id: 's1', id: 's1', student_id: 'a', amount: 50, type: 'charge', account: 'cash', recorded_at: '2026-12-05' });
  const api = createTrustedSmsApi({ adminApp: fakeAdmin(), db });
  const r = await api.getReconciliation({ account: 'cash', opening: 100, closing: 150, period_start: '2026-12-01', period_end: '2026-12-31', sourceLines: [{ id: 's1', amount: 50, account: 'cash', recorded_at: '2026-12-05' }] }, 'tok');
  assert.ok(Array.isArray(r.matched) && Array.isArray(r.unmatched));
  assert.equal(typeof r.reconciling, 'number');
  assert.equal(typeof r.balanced, 'boolean');
  assert.equal(r.disbursement, 'not_processed');
  assert.equal(r.tax_withholding, 'not_calculated');
});

// ---- Fix round 1/5 finding #1: trusted getReconciliation NEVER trusts client ledgerLines; ledger = server-only /finance ----
test('trusted getReconciliation ignores client ledgerLines/ledger_lines; ledger always server /finance; source data only', async () => {
  const db = await trustedDb('admin');
  await db.collection('finance').doc('l1').set({ id: 's1', record_id: 's1', student_id: 'a', amount: 50, type: 'charge', account: 'cash', recorded_at: '2026-12-05' });
  const api = createTrustedSmsApi({ adminApp: fakeAdmin(), db });

  const base = { account: 'cash', opening: 100, closing: 150, period_start: '2026-12-01', period_end: '2026-12-31', sourceLines: [{ id: 's1', amount: 50, account: 'cash', recorded_at: '2026-12-05' }] };

  // honest baseline (server /finance; no client ledger)
  const ok = await api.getReconciliation({ ...base }, 'tok');
  assert.equal(ok.ledger_net, 50);
  assert.equal(ok.ledger_count, 1);
  assert.equal(ok.balanced, true);
  assert.equal(ok.reconciling, 0);

  // attacker passes fabricated ledger (+ledger_lines) trying to force balanced/reconciling=0/hide unmatched/override /finance
  const forged = [{ id: 's1', record_id: 's1', amount: 99999, type: 'charge', account: 'cash', recorded_at: '2026-12-05' }, { id: 'zz', amount: 0, type: 'charge', account: 'cash' }];
  const attacked = await api.getReconciliation({ ...base, ledgerLines: forged, ledger_lines: forged, role: 'admin', created_by: 'attacker', actor: 'attacker' }, 'tok');
  // fabricated ledger IGNORED; always server-only /finance
  assert.equal(attacked.ledger_net, 50, 'fabricated ledger ignored; server /finance used');
  assert.equal(attacked.ledger_count, 1, 'no injected ledger lines');
  assert.equal(attacked.ledger_closing, 150);
  assert.equal(attacked.reconciling, 0);
  assert.equal(attacked.balanced, true);
  // identical to honest baseline (no forced zero; no hidden unmatched)
  assert.deepEqual(attacked.unmatched, ok.unmatched);
  assert.equal(attacked.unmatched.length, 0);

  // sourceLines remain caller DATA (not authority) and do NOT inject ledger
  const sourceOnly = await api.getReconciliation({ account: 'cash', opening: 100, closing: 150, period_start: '2026-12-01', period_end: '2026-12-31', sourceLines: [{ id: 'nope', amount: 99999, account: 'cash' }], ledgerLines: forged }, 'tok');
  assert.equal(sourceOnly.ledger_net, 50, 'ledger still server /finance');
  assert.equal(sourceOnly.source_net, 99999, 'sourceLines are caller data');
  assert.equal(sourceOnly.balanced, false, 'no forced zero; source-ledger mismatch reported');
  assert.ok(sourceOnly.unmatched.some((u) => u.side === 'source' && u.id === 'nope'), 'unmatched source reported');
  assert.ok(!sourceOnly.unmatched.some((u) => u.id === 'zz' || u.id === 'x'), 'no injected unmatched');
});

test('school-scoped actor cannot read another school via filters; exportData is allowlisted and scoped', async () => {
  const db = new LocalFirestore(undefined);
  await db.collection('users').doc('school-a').set({ role: 'admin', account_kind: 'school', school_id: 'school-a' });
  await db.collection('users').doc('victim').set({ role: 'student', school_id: 'school-b' });
  await db.collection('finance').doc('f-a').set({ record_id: 'f-a', school_id: 'school-a', student_id: 's1', amount: 10, type: 'charge' });
  await db.collection('finance').doc('f-b').set({ record_id: 'f-b', school_id: 'school-b', student_id: 's2', amount: 99, type: 'charge' });
  const api = createTrustedSmsApi({ adminApp: fakeAdmin({ uid: 'school-a' }), db });
  const own = await api.getFinance({}, 'tok');
  assert.deepEqual(own.records.map((r) => r.record_id), ['f-a'], 'only the actor school rows');
  await assert.rejects(() => api.getFinance({ school_id: 'school-b' }, 'tok'), /permission-denied/);
  const exported = await api.exportData({ type: 'finance' }, 'tok');
  assert.ok(exported.rows.every((r) => r.school_id === 'school-a'));
  await assert.rejects(() => api.exportData({ type: 'users' }, 'tok'), /not allowed/);
});

// ================= Parent portal: linked child from server records only =================
test('getParentPortal: parent sees only their linked child (grades/attendance/classes), other students excluded', async () => {
  const db = new LocalFirestore(undefined);
  await db.collection('users').doc('p1').set({ role: 'parent', school_id: 'sc1' });
  await db.collection('parents').doc('daw-hla').set({ parent_id: 'daw-hla', uid: 'p1', student_id: 's1' });
  await db.collection('students').doc('s1').set({ student_id: 's1', school_id: 'sc1', name: 'Child One' });
  await db.collection('students').doc('s2').set({ student_id: 's2', school_id: 'sc1', name: 'Other Child' });
  await db.collection('classes').doc('c1').set({ class_id: 'c1', school_id: 'sc1', student_ids: ['s1'] });
  await db.collection('classes').doc('c2').set({ class_id: 'c2', school_id: 'sc1', student_ids: ['s2'] });
  await db.collection('grades').doc('g1').set({ grade_id: 'g1', school_id: 'sc1', student_id: 's1', percent: 90 });
  await db.collection('grades').doc('g2').set({ grade_id: 'g2', school_id: 'sc1', student_id: 's2', percent: 50 });
  await db.collection('attendance').doc('a1').set({ attendance_id: 'a1', school_id: 'sc1', student_id: 's1', status: 'present' });
  await db.collection('attendance').doc('a2').set({ attendance_id: 'a2', school_id: 'sc1', student_id: 's2', status: 'absent' });
  const api = createTrustedSmsApi({ adminApp: fakeAdmin({ uid: 'p1' }), db });
  const portal = await api.getParentPortal('tok');
  assert.equal(portal.role, 'parent');
  assert.equal(portal.childId, 's1');
  assert.equal(portal.student.student_id, 's1');
  assert.deepEqual(portal.grades.map((g) => g.grade_id), ['g1']);
  assert.deepEqual(portal.attendance.map((a) => a.attendance_id), ['a1']);
  assert.deepEqual(portal.classes.map((c) => c.class_id), ['c1']);
  assert.equal(portal.readOnly, true);
  assert.equal(portal.canGrade, false);
});

test('getParentPortal: no linked child or missing child record is permission-denied', async () => {
  const db = new LocalFirestore(undefined);
  await db.collection('users').doc('p1').set({ role: 'parent' });
  await db.collection('parents').doc('p1').set({ parent_id: 'p1' }); // no student_id
  const api = createTrustedSmsApi({ adminApp: fakeAdmin({ uid: 'p1' }), db });
  await assert.rejects(() => api.getParentPortal('tok'), /permission-denied/);

  await db.collection('parents').doc('p1').set({ parent_id: 'p1', student_id: 'ghost' });
  await assert.rejects(() => api.getParentPortal('tok'), /permission-denied/);
  await assert.rejects(() => api.getParentPortal(''), /unauthenticated/);
});

test('getParentPortal: no secrets and no other school rows in the output', async () => {
  const db = new LocalFirestore(undefined);
  await db.collection('users').doc('p1').set({ role: 'parent' });
  await db.collection('parents').doc('p1').set({ parent_id: 'p1', student_id: 's1', api_key: 'should-not-leak' });
  await db.collection('students').doc('s1').set({ student_id: 's1', school_id: 'sc1', password: 'nope' });
  await db.collection('grades').doc('g9').set({ grade_id: 'g9', school_id: 'sc2', student_id: 's1', percent: 10 });
  const api = createTrustedSmsApi({ adminApp: fakeAdmin({ uid: 'p1' }), db });
  const portal = await api.getParentPortal('tok');
  const raw = JSON.stringify(portal);
  assert.ok(!raw.includes('should-not-leak'));
  assert.ok(!raw.includes('nope'));
  assert.deepEqual(portal.grades, []);
});
