// Task 1 (TDD): server-side role checks. app/roles.mjs `can(actor, action, resource)`.
// Default deny. Roles: admin/teacher/student/parent. Actor always server-side;
// never a client-claimed role. No secrets. No real-auth claim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { can, ROLES } from '../app/roles.mjs';

const admin = { uid: 'local-admin', role: 'admin' };
const teacher = { uid: 't1', role: 'teacher' };
const student = { uid: 's1', role: 'student' };
const parent = { uid: 'p1', role: 'parent' };

test('roles are exactly admin/teacher/student/parent', () => {
 assert.deepEqual([...ROLES].sort(), ['admin', 'parent', 'student', 'teacher']);
});

// ---------- required failing tests (plan step 1) ----------

test('can default deny', () => {
 // unknown action
 assert.equal(can(admin, 'definitely-not-an-action', {}), false);
 assert.equal(can(admin, '', {}), false);
 assert.equal(can(admin, null, {}), false);
 assert.equal(can(admin, undefined, {}), false);
 assert.equal(can(admin, 42, {}), false);
 // null / malformed actor
 assert.equal(can(null, 'admin', {}), false);
 assert.equal(can(undefined, 'admin', {}), false);
 assert.equal(can({}, 'admin', {}), false);
 assert.equal(can({ uid: 'x' }, 'admin', {}), false); // no role
 assert.equal(can('admin', 'admin', {}), false); // actor must be object
 // unknown resource shapes never widen access; result is always a boolean
 assert.equal(typeof can(teacher, 'grade.submit', null), 'boolean');
 assert.equal(can(teacher, 'unknown.action', null), false);
 assert.equal(can(admin, 'school.create', undefined), true);
 // nothing granted by default: a known role + unknown action is denied
 for (const role of ROLES) assert.equal(can({ uid: 'u', role }, 'some.random.action', {}), false);
});

test('teacher cannot admin', () => {
 assert.equal(can(teacher, 'admin', {}), false);
 assert.equal(can(teacher, 'staff.create', {}), false);
 assert.equal(can(teacher, 'staff.admin', {}), false);
 assert.equal(can(teacher, 'teacher.create', {}), false);
 assert.equal(can(teacher, 'school.create', {}), false);
 assert.equal(can(teacher, 'school.update', {}), false);
 assert.equal(can(teacher, 'user.create', {}), false);
 assert.equal(can(teacher, 'user.update', {}), false);
 assert.equal(can(teacher, 'user.delete', {}), false);
 assert.equal(can(teacher, 'onboarding', {}), false);
 // client-claimed admin role inside a teacher actor object does not matter: only server-set role is read,
 // and only a real admin role passes. A teacher actor with extra junk is still teacher.
 assert.equal(can({ uid: 't1', role: 'teacher', isAdmin: true, admin: true }, 'admin', {}), false);
 assert.equal(can({ uid: 't1', role: 'teacher', claims: { role: 'admin' } }, 'admin', {}), false);
 // admin can admin
 assert.equal(can(admin, 'admin', {}), true);
 assert.equal(can(admin, 'staff.create', {}), true);
 assert.equal(can(admin, 'school.create', {}), true);
});

test('parent cannot finance', () => {
 for (const action of ['finance', 'finance.read', 'finance.write', 'payroll.read', 'payroll.write', 'createFinance', 'getFinance']) {
  assert.equal(can(parent, action, {}), false, `parent denied ${action}`);
 }
 // parent is not admin either
 assert.equal(can(parent, 'admin', {}), false);
 assert.equal(can(parent, 'staff.create', {}), false);
 // no role can finance unless granted; unknown role cannot
 assert.equal(can({ uid: 'x', role: 'bookkeeper' }, 'finance.read', {}), false);
 // admin can finance (server-side)
 assert.equal(can(admin, 'finance', {}), true);
 assert.equal(can(admin, 'finance.read', {}), true);
 assert.equal(can(admin, 'finance.write', {}), true);
});

test('unknown role denied', () => {
 for (const role of ['librarian', 'administration', 'superadmin', 'ADMIN', 'owner', '', null, undefined, 42, 'admin ', 'administrator']) {
  assert.equal(can({ uid: 'u', role }, 'admin', {}), false, `role ${JSON.stringify(role)} denied`);
  assert.equal(can({ uid: 'u', role }, 'school.create', {}), false);
  assert.equal(can({ uid: 'u', role }, 'finance.read', {}), false);
  assert.equal(can({ uid: 'u', role }, 'grade.submit', {}), false);
 }
});

// ---------- role surface ----------

test('student/parent cannot onboard staff or schools; teacher grade scope', () => {
 for (const actor of [teacher, student, parent]) {
  assert.equal(can(actor, 'staff.create', {}), false);
  assert.equal(can(actor, 'teacher.create', {}), false);
  assert.equal(can(actor, 'school.create', {}), false);
 }
 // teacher may submit grades; student/parent may not
 assert.equal(can(teacher, 'grade.submit', {}), true);
 assert.equal(can(admin, 'grade.submit', {}), true);
 assert.equal(can(student, 'grade.submit', {}), false);
 assert.equal(can(parent, 'grade.submit', {}), false);
});

test('actor identity never comes from a client-shaped argument; extra fields ignored', () => {
 // `role` must be a real server-set field; junk fields do not grant
 assert.equal(can({ uid: 'u', role: 'admin', source: 'client' }, 'admin', {}), true); // role itself is server-set in main
 assert.equal(can({ uid: 'u', role: 'admin' }, 'admin', { role: 'teacher' }), true); // resource junk irrelevant
 // action matching is exact; no prefix/wildcard escalation
 assert.equal(can(admin, 'admin.extra', {}), false);
 assert.equal(can(admin, 'school.create.evil', {}), false);
 // `__proto__` / prototype pollution cannot inject permissions
 assert.equal(can(JSON.parse('{"uid":"u","role":"teacher","__proto__":{"role":"admin"}}'), 'admin', {}), false);
 assert.equal(can({ uid: 'u', role: 'teacher', constructor: { role: 'admin' } }, 'admin', {}), false);
});
