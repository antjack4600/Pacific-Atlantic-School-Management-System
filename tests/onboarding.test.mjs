// Task 1 (TDD): staff/teacher onboarding schema.
// validateStaff(input) -> { ok, value, errors }; slugId; normalizeStaff.
// Flat scalars only; no secrets; no unknown fields; no grading changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateStaff, slugId, normalizeStaff, createTeacher, createSchool } from '../app/onboarding.mjs';
import { ROLES, isValidTeacher, isValidSchool, isValidRole } from '../sms/sms-types.mjs';

const SERVER_ADMIN = { uid: 'local-admin', role: 'admin' }; // server-side actor only

// ---------- required failing tests (plan step 1) ----------

test('validateStaff rejects missing name', () => {
 const r = validateStaff({ teacher_id: 'ada' });
 assert.equal(r.ok, false);
 assert.ok(Array.isArray(r.errors) && r.errors.length > 0);
 assert.ok(r.errors.some((e) => /name/i.test(e)));
 // no name at all
 assert.equal(validateStaff({}).ok, false);
 assert.equal(validateStaff({ name: '   ' }).ok, false);
 assert.equal(validateStaff({ name: '' }).ok, false);
 assert.equal(validateStaff(null).ok, false);
 assert.equal(validateStaff(undefined).ok, false);
 assert.equal(validateStaff('Ada').ok, false);
});

test('teacher_id slug', () => {
 // explicit teacher_id is slugified
 assert.equal(validateStaff({ name: 'Ada', teacher_id: 'Ada Lovelace' }).value.teacher_id, 'ada-lovelace');
 assert.equal(validateStaff({ name: 'Ada', teacher_id: '  ADA  ' }).value.teacher_id, 'ada');
 // derived from name when omitted
 assert.equal(validateStaff({ name: 'Ada Lovelace' }).value.teacher_id, 'ada-lovelace');
 // slugId primitive
 assert.equal(slugId('Jane Smith'), 'jane-smith');
 assert.equal(slugId('  Hello, World!  '), 'hello-world');
 assert.equal(slugId('Ada  Lovelace'), 'ada-lovelace');
 assert.equal(slugId('ALREADY-SLUG'), 'already-slug');
 assert.equal(slugId('a/b\\c:d'), 'a-b-c-d');
 assert.equal(slugId(''), '');
 assert.equal(slugId(null), '');
 assert.equal(slugId(undefined), '');
 assert.equal(slugId('---'), '');
 // no path traversal / no spaces in ids
 assert.ok(!validateStaff({ name: 'x', teacher_id: '../etc/passwd' }).value.teacher_id.includes('..'));
 assert.ok(!validateStaff({ name: 'x', teacher_id: 'a b' }).value.teacher_id.includes(' '));
});

test('uid!==teacher_id allowed', () => {
 const r = validateStaff({ name: 'Ada', teacher_id: 'ada-lovelace', uid: 'firebase-uid-9f8e7d' });
 assert.equal(r.ok, true, r.errors?.join('; '));
 assert.equal(r.value.teacher_id, 'ada-lovelace');
 assert.equal(r.value.uid, 'firebase-uid-9f8e7d');
 assert.notEqual(r.value.uid, r.value.teacher_id);
 // uid optional; omitted fine
 assert.equal(validateStaff({ name: 'Ada' }).value.uid, undefined);
 // uid is NOT slugified (identity keyed by server, separate from teacher_id)
 assert.equal(validateStaff({ name: 'Ada', uid: 'User-Uid_ABC123' }).value.uid, 'User-Uid_ABC123');
});

test('role invalid rejected', () => {
 for (const role of ['librarian', 'administration', 'superadmin', 'owner', 'ADMINX', 'teacher ', 42, {}, [], 'guest', '']) {
  // note: '' treated as absent -> default; everything non-empty invalid must reject
  if (role === '') continue;
  const r = validateStaff({ name: 'Ada', role });
  assert.equal(r.ok, false, `role ${JSON.stringify(role)} must be rejected`);
 }
 // valid roles pass; default teacher for staff onboarding
 assert.equal(validateStaff({ name: 'Ada', role: 'teacher' }).value.role, 'teacher');
 assert.equal(validateStaff({ name: 'Ada', role: 'admin' }).value.role, 'admin');
 assert.equal(validateStaff({ name: 'Ada' }).value.role, 'teacher');
 assert.deepEqual([...ROLES].sort(), ['admin', 'parent', 'student', 'teacher']);
 assert.equal(isValidRole('librarian'), false);
});

test('no secrets', () => {
 const secretKeys = [
  'password', 'passwd', 'secret', 'token', 'access_token', 'refresh_token',
  'api_key', 'apiKey', 'private_key', 'service_account', 'serviceAccount',
  'credentials', 'credential', 'client_secret', 'bearer', 'session', 'cookie',
 ];
 for (const key of secretKeys) {
  const r = validateStaff({ name: 'Ada', [key]: 'hunter2-super-secret' });
  assert.equal(r.ok, false, `${key} must be rejected`);
  assert.ok(!JSON.stringify(r).includes('hunter2-super-secret'), `${key} value must not leak`);
 }
 // secrets nested in objects are rejected (flat scalars only; no nesting)
 assert.equal(validateStaff({ name: 'Ada', contact: { password: 'x' } }).ok, false);
 // secrets never reach output value
 const r = validateStaff({ name: 'Ada', school_id: 's1' });
 assert.ok(!('password' in (r.value || {})));
 // case-insensitive key matching
 assert.equal(validateStaff({ name: 'Ada', Password: 'x' }).ok, false);
 assert.equal(validateStaff({ name: 'Ada', API_KEY: 'x' }).ok, false);
});

// ---------- schema shape ----------

test('normalizeStaff produces a flat scalar staff doc with safe defaults', () => {
 const v = normalizeStaff({ name: '  Ada Lovelace ', subject_id: 'Math', school_id: 'Pacific Atlantic', email: 'ADA@example.org' });
 assert.equal(v.name, 'Ada Lovelace');
 assert.equal(v.teacher_id, 'ada-lovelace');
 assert.equal(v.subject_id, 'math');
 assert.equal(v.school_id, 'pacific-atlantic');
 assert.equal(v.email, 'ada@example.org');
 assert.equal(v.role, 'teacher');
 assert.equal(v.status, 'active');
 // flat scalars only: no nested objects/arrays
 for (const val of Object.values(v)) {
  assert.ok(val === null || ['string', 'number', 'boolean', 'undefined'].includes(typeof val), `nested value: ${JSON.stringify(val)}`);
 }
});

test('validateStaff rejects unknown fields for security', () => {
 assert.equal(validateStaff({ name: 'Ada', hacker: 'x' }).ok, false);
 assert.equal(validateStaff({ name: 'Ada', __proto__: { role: 'admin' } }).ok, true); // proto never sets role
 assert.notEqual(validateStaff({ name: 'Ada' }).value.role, 'admin');
});

test('validateStaff rejects nested / non-scalar values (flat scalar CSV/XLSX)', () => {
 assert.equal(validateStaff({ name: 'Ada', employment: { type: 'full' } }).ok, false);
 assert.equal(validateStaff({ name: 'Ada', pay: { base: 1 } }).ok, false);
 assert.equal(validateStaff({ name: 'Ada', school_id: ['a'] }).ok, false);
});

test('validateStaff optional fields: subject_id/school_id/uid/email/employment/status/pay', () => {
 const r = validateStaff({
  name: 'Ada Lovelace', teacher_id: 'ada', subject_id: 'Mathematics', school_id: 'Pacific Atlantic',
  uid: 'u-123', email: 'ada@example.org', employment: 'full_time', status: 'active', pay: 42000,
 });
 assert.equal(r.ok, true, r.errors?.join('; '));
 assert.equal(r.value.subject_id, 'mathematics');
 assert.equal(r.value.school_id, 'pacific-atlantic');
 assert.equal(r.value.employment, 'full_time');
 assert.equal(r.value.pay, 42000);
 // no `class_id` grade shape is introduced
 assert.ok(!('class_id' in r.value));
 // invalid email rejected when provided
 assert.equal(validateStaff({ name: 'Ada', email: 'not-an-email' }).ok, false);
 assert.equal(validateStaff({ name: 'Ada', email: '' }).value.email, undefined);
 // invalid status rejected; default active
 assert.equal(validateStaff({ name: 'Ada', status: 'napping' }).ok, false);
 assert.equal(validateStaff({ name: 'Ada' }).value.status, 'active');
 // negative pay rejected (no negative money outside credit/refund)
 assert.equal(validateStaff({ name: 'Ada', pay: -5 }).ok, false);
 assert.equal(validateStaff({ name: 'Ada', pay: NaN }).ok, false);
 assert.equal(validateStaff({ name: 'Ada', pay: Infinity }).ok, false);
});

test('unknown fields preserved? no -> rejected; existing records stay valid (additive)', () => {
 // a pre-existing minimal teacher record still validates
 assert.equal(validateStaff({ teacher_id: 't1', name: 'Old Teacher', subject_id: 'general' }).ok, true);
 // isValidTeacher is additive: old shapes remain valid
 assert.equal(isValidTeacher({ teacher_id: 't1', name: 'Old Teacher', subject_id: 'general' }), true);
 assert.equal(isValidTeacher({ teacher_id: 't1', name: 'Old Teacher' }), true); // subject_id not forced
 assert.equal(isValidTeacher({ teacher_id: 't1', name: 'T', role: 'teacher', status: 'active', uid: 'u', email: 'e@x.org', school_id: 's' }), true);
 assert.equal(isValidTeacher({ teacher_id: 't1', name: 'T', role: 'librarian' }), false);
 assert.equal(isValidTeacher({ name: 'no id' }), false);
});

// ---------- school ----------

test('sms:createSchool shape (pure): school_id slug + name + created_at, no secrets', () => {
 const s = createSchool({ name: 'Pacific Atlantic School' }, { actor: SERVER_ADMIN, now: () => '2026-12-03T00:00:00Z' });
 assert.equal(s.school_id, 'pacific-atlantic-school');
 assert.equal(s.name, 'Pacific Atlantic School');
 assert.equal(s.created_at, '2026-12-03T00:00:00Z');
 assert.equal(isValidSchool(s), true);
 // explicit id
 assert.equal(createSchool({ name: 'X', school_id: 'PAS' }, { actor: SERVER_ADMIN }).school_id, 'pas');
 // missing name rejected
 assert.throws(() => createSchool({}, { actor: SERVER_ADMIN }));
 // no secrets
 assert.throws(() => createSchool({ name: 'X', api_key: 'k' }, { actor: SERVER_ADMIN }));
 // secrets never in output
 assert.ok(!JSON.stringify(s).includes('secret'));
 // school_id default safe when omitted -> derived slug, not cross-school
 assert.ok(typeof s.school_id === 'string' && s.school_id.length > 0);
});

// ---------- teacher creation (what sms:createTeacher persists/returns) ----------

test('sms:createTeacher output shape: {teacher_id,name,subject_id,school_id?,uid?,email?,role,status,...}', () => {
 const t = createTeacher({
  name: 'Ada Lovelace', subject_id: 'Math', school_id: 'Pacific Atlantic',
  uid: 'uid-123', email: 'ada@example.org',
 }, { actor: SERVER_ADMIN, now: () => '2026-12-03T00:00:00Z' });
 assert.equal(t.teacher_id, 'ada-lovelace');
 assert.equal(t.name, 'Ada Lovelace');
 assert.ok('subject_id' in t);
 assert.equal(t.role, 'teacher'); // role='teacher'; never client-claimed admin
 assert.equal(t.status, 'active');
 assert.equal(t.uid, 'uid-123');
 assert.equal(t.email, 'ada@example.org');
 assert.equal(t.school_id, 'pacific-atlantic');
 assert.equal(isValidTeacher(t), true);
 // optional keys present-or-absent cleanly
 const min = createTeacher({ name: 'Bob' }, { actor: SERVER_ADMIN });
 assert.equal(min.teacher_id, 'bob');
 assert.equal(min.role, 'teacher');
 assert.equal(min.status, 'active');
 assert.ok(!('uid' in min) || min.uid === undefined);
 assert.ok(!('email' in min) || min.email === undefined);
 assert.ok(!('school_id' in min) || min.school_id === undefined);
});

test('server-side role checks: actor always server-side; never client role', () => {
 // non-admin server actor cannot onboard
 assert.throws(() => createTeacher({ name: 'X' }, { actor: { uid: 't', role: 'teacher' } }), /permission/i);
 assert.throws(() => createTeacher({ name: 'X' }, { actor: { uid: 'p', role: 'parent' } }), /permission/i);
 assert.throws(() => createTeacher({ name: 'X' }, { actor: { uid: 's', role: 'student' } }), /permission/i);
 assert.throws(() => createTeacher({ name: 'X' }, { actor: null }), /permission|unauthenticated/i);
 assert.throws(() => createTeacher({ name: 'X' }, {}), /permission|unauthenticated/i);
 // unknown server role denied
 assert.throws(() => createTeacher({ name: 'X' }, { actor: { uid: 'x', role: 'librarian' } }), /permission/i);
 // client-claimed role inside data does NOT change actor and does NOT elevate
 const forged = createTeacher({ name: 'X', role: 'teacher' }, { actor: SERVER_ADMIN });
 assert.equal(forged.role, 'teacher'); // created teacher is always role 'teacher'
 assert.throws(
  () => createTeacher({ name: 'X', role: 'admin' }, { actor: { uid: 't', role: 'teacher' } }),
  /permission/i,
  'staff data role must not substitute for a server-side admin actor',
 );
 // school create also requires server-side admin
 assert.throws(() => createSchool({ name: 'S' }, { actor: { uid: 't', role: 'teacher' } }), /permission/i);
});

test('pay numeric-only finite>=0 round2; no negative string; no non-numeric; no unrounded money', () => {
 // reject negative numeric + negative strings + non-numeric strings + non-finite + nested
 const bad = [-5, '-5', '-5.00', 'abc', 'not-a-number', '', '5.555x', '5 USD', ' 5', NaN, Infinity, -Infinity, {}, [], true];
 for (const pay of bad) {
  assert.equal(validateStaff({ name: 'Ada', pay }).ok, false, `pay ${JSON.stringify(pay)} rejected`);
 }
 // no `typeof pay==='string'` money path: numeric strings are rejected entirely
 assert.equal(validateStaff({ name: 'Ada', pay: '5.555' }).ok, false, 'numeric string pay rejected');
 assert.equal(validateStaff({ name: 'Ada', pay: '42000' }).ok, false, 'numeric string pay rejected');
 // finite >=0 number; round money 2
 assert.equal(validateStaff({ name: 'Ada', pay: 5.555 }).value.pay, 5.56);
 assert.equal(validateStaff({ name: 'Ada', pay: 5.554 }).value.pay, 5.55);
 assert.equal(validateStaff({ name: 'Ada', pay: 42000 }).value.pay, 42000);
 assert.equal(validateStaff({ name: 'Ada', pay: 0 }).value.pay, 0);
 assert.equal(typeof validateStaff({ name: 'Ada', pay: 5.555 }).value.pay, 'number');
 // normalizeStaff must not smuggle unrounded / string / negative money
 assert.equal(normalizeStaff({ name: 'Ada', pay: 5.555 }).pay, 5.56);
 assert.ok(!('pay' in normalizeStaff({ name: 'Ada', pay: '-5' })));
 assert.ok(!('pay' in normalizeStaff({ name: 'Ada', pay: 'abc' })));
 // isValidTeacher matches numeric-only finite>=0
 assert.equal(isValidTeacher({ teacher_id: 't', name: 'T', pay: 5.56 }), true);
 assert.equal(isValidTeacher({ teacher_id: 't', name: 'T', pay: -5 }), false);
 assert.equal(isValidTeacher({ teacher_id: 't', name: 'T', pay: '-5' }), false);
 assert.equal(isValidTeacher({ teacher_id: 't', name: 'T', pay: 'abc' }), false);
 assert.equal(isValidTeacher({ teacher_id: 't', name: 'T', pay: '5.555' }), false);
 assert.equal(isValidTeacher({ teacher_id: 't', name: 'T', pay: NaN }), false);
 assert.equal(isValidTeacher({ teacher_id: 't', name: 'T', pay: Infinity }), false);
 // no payment processing / no negative money outside credit/refund
 assert.equal(validateStaff({ name: 'Ada', pay: -0.01 }).ok, false);
});
