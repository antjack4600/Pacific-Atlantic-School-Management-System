import test from 'node:test';
import assert from 'node:assert/strict';

import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const EMULATOR = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const PROJECT_ID = 'pacific-atlantic-sms';

async function signInCustomToken(uid) {
  const appName = `rules-${uid}`;
  const app = getApps().find((a) => a.name === appName) || initializeApp({ projectId: PROJECT_ID }, appName);
  const customToken = await getAuth(app).createCustomToken(uid);
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
  const res = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake-api-key`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: customToken, returnSecureToken: true }),
  });
  const body = await res.json();
  if (!res.ok || !body.idToken) throw new Error(`emulator sign-in failed: ${JSON.stringify(body)}`);
  return body.idToken;
}

async function firestoreRequest(method, documentPath, { idToken, body } = {}) {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8081';
  const url = `http://${host}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${documentPath}`;
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json', ...(idToken ? { authorization: `Bearer ${idToken}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.text() };
}

async function seed() {
  const app = getApps().find((a) => a.name === 'rules-admin-seed') || initializeApp({ projectId: PROJECT_ID }, 'rules-admin-seed');
  const db = getFirestore(app);
  await db.collection('users').doc('teacher-1').set({ user_id: 'teacher-1', email: 't1@example.test', role: 'teacher', school_id: 'school-1', teacher_id: 'teacher-1' });
  await db.collection('users').doc('teacher-2').set({ user_id: 'teacher-2', email: 't2@example.test', role: 'teacher', school_id: 'school-1', teacher_id: 'teacher-2' });
  await db.collection('users').doc('student-1').set({ user_id: 'student-1', email: 's1@example.test', role: 'student', school_id: 'school-1', student_id: 'student-1' });
  await db.collection('users').doc('admin-1').set({ user_id: 'admin-1', email: 'a1@example.test', role: 'admin', school_id: 'school-1', teacher_id: 'admin-1' });
  await db.collection('worksheets').doc('100001').set({
    worksheet_id: '100001', printed_id: '100001', source_app: 'pedalion', source_id: 'source-1', external_ref_id: 'pedalion-worksheet-source-1',
    title: 'Nouns', subject_id: 'english', grade: 'Grade 4', topic: 'Nouns', kind: 'assignment', assessment_type: 'assignment',
    teacher_id: 'teacher-1', created_by: 'teacher-1', school_id: 'school-1', class_id: 'class-1', pasms_user_id: 'teacher-1',
    question_ids: ['q1'], questions: { q1: { text: 'Pick', options: ['a', 'b'], correct: 0 } }, answer_key: { q1: { answer: 'a' } }, answer_sheet: 'x',
    points_per_question: { q1: 1 }, total_points: 1, printed_qr_payload: '100001', rendered_printed_content: 'x', sync_error: '', created_at: '2026-12-08T00:00:00Z',
  });
}

test('Firestore emulator rules: scoped read + server-only + answer key + answer sheet + correct + no class_id grade + no secrets + no proto', { skip: !EMULATOR }, async () => {
  await seed();
  const teacherToken = await signInCustomToken('teacher-1');
  const otherTeacherToken = await signInCustomToken('teacher-2');
  const studentToken = await signInCustomToken('student-1');
  const adminToken = await signInCustomToken('admin-1');

  const teacherRead = await firestoreRequest('GET', 'worksheets/100001', { idToken: teacherToken });
  assert.equal(teacherRead.status, 200, teacherRead.body);
  const teacherDoc = JSON.parse(teacherRead.body); // raw read is scope restricted; fields not leaked to student.
  assert.ok(teacherDoc.fields.answer_key); // canonical key in `worksheets`, readable only to scoped teacher/admin + trusted server.
  assert.ok(teacherDoc.fields.answer_sheet);
  assert.equal((await firestoreRequest('GET', 'worksheets/100001', { idToken: adminToken })).status, 200); // `/users.role=admin`, no duplicate `/admins`.
  assert.equal(teacherDoc.fields.questions.mapValue.fields.q1.mapValue.fields.correct.integerValue, '0');

  assert.notEqual((await firestoreRequest('GET', 'worksheets/100001', { idToken: otherTeacherToken })).status, 200);
  assert.notEqual((await firestoreRequest('GET', 'worksheets/100001', { idToken: studentToken })).status, 200);
  assert.notEqual((await firestoreRequest('GET', 'worksheets/100001')).status, 200);
  assert.notEqual((await firestoreRequest('GET', 'worksheets/100001/answer-key', { idToken: studentToken })).status, 200); // API route, not Firestore doc; deny anyway.
  assert.notEqual((await firestoreRequest('POST', 'worksheets/100002', { idToken: teacherToken, body: { fields: {} } })).status, 201);
  assert.notEqual((await firestoreRequest('PATCH', 'worksheets/100001', { idToken: teacherToken, body: { fields: {} } })).status, 200);
  assert.notEqual((await firestoreRequest('DELETE', 'worksheets/100001', { idToken: teacherToken })).status, 200);
  assert.notEqual((await firestoreRequest('GET', 'worksheet_keys/100001', { idToken: teacherToken })).status, 200);
  assert.notEqual((await firestoreRequest('GET', 'sync_outbox/event-1', { idToken: teacherToken })).status, 200);
  assert.notEqual((await firestoreRequest('GET', 'audit/event-1', { idToken: teacherToken })).status, 200);
  assert.notEqual((await firestoreRequest('GET', 'id_sequences/worksheets', { idToken: teacherToken })).status, 200);
  assert.notEqual((await firestoreRequest('POST', 'sync_outbox/event-1', { idToken: teacherToken, body: { fields: {} } })).status, 201);

  // Results are scope checked; `/grades` remains server-only and no `class_id` can be added.
  assert.notEqual((await firestoreRequest('POST', 'grades/grade-1', { idToken: teacherToken, body: { fields: { class_id: { stringValue: 'x' } } } })).status, 201);
});
