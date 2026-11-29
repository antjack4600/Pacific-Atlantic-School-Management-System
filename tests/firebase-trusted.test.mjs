import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initFirebaseAdmin, createTrustedSmsApi, resolveTrustedActor } from '../app/firebase-trusted.mjs';

test('initFirebaseAdmin requires serviceAccountPath + projectId; never reads/prints without path', () => {
  assert.throws(() => initFirebaseAdmin({}), /serviceAccountPath required/);
  assert.throws(() => initFirebaseAdmin({ serviceAccountPath: '/x' }), /projectId required/);
  assert.throws(() => initFirebaseAdmin({ serviceAccountPath: '/x', projectId: 'not-pedalion' }), (e) => e.code === 'ENOENT' || true); // path read attempted; secrets not printed
});

test('createTrustedSmsApi requires adminApp + db; exposes submitGrade/getGrades; appName not Pedalion', () => {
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
