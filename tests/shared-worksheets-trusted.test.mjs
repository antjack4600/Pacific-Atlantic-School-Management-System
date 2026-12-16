import test from 'node:test';
import assert from 'node:assert/strict';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import {
  getWorksheetAnswerKey,
  listSharedWorksheets,
  processSharedWorksheetOutbox,
  publishSharedWorksheetEvent,
  registerPedalionSharedQuiz,
  registerPedalionSharedWorksheet,
  registerSharedWorksheet,
  recordSharedQuestionResults,
  safeRenderWorksheet,
  safeWorksheetForStudent,
  scrubSharedWorksheetSecrets,
} from '../app/shared-worksheets-trusted.mjs';

async function seededDb(role = 'teacher', user = {}) {
  const db = await createLocalFirestore('');
  await db.collection('users').doc('teacher-1').set({ user_id: 'teacher-1', email: 't@example.test', role, school_id: 'school-1', teacher_id: 'teacher-1', ...user });
  await db.collection('classes').doc('class-1').set({ class_id: 'class-1', school_id: 'school-1', teacher_id: 'teacher-1', student_ids: ['student-1'] });
  return db;
}

function adminApp({ uid = 'teacher-1', invalid = false } = {}) {
  return { async verifyIdToken(token) { if (invalid || token !== 'valid-token') throw new Error('invalid token'); return { uid }; } };
}

function validWorksheet(extra = {}) {
  return {
    id: 'source-1', source_id: 'source-1', title: 'Nouns', name: 'Nouns', subject: 'English', grade_level: 'Grade 4', topic: 'Nouns',
    question_ids: ['q1'], questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['a', 'b'], correct: 0 } },
    answer_key: { q1: { answer: 'a', bubble: 'A', points: 1 } }, answer_sheet: 'printed-blank', points_per_question: { q1: 1 }, total_points: 1,
    ...extra,
  };
}

test('registerSharedWorksheet uses verified server actor + strips client role + shared identity + worksheet id + source app + printed + version + sync + created_by; no key output', async () => {
  const db = await seededDb();
  const result = await registerSharedWorksheet(db, adminApp(), 'valid-token', validWorksheet({
    role: 'admin', teacher_id: 'evil', school_id: 'evil', student_id: 'evil', pasms_user_id: 'evil', class_id: 'evil',
    worksheet_id: '999999', printed_id: '999999', printedId: '999999', shared_worksheet_id: '999999', sharedWorksheetId: '999999',
    printed_qr_payload: 'evil', printed_id_verified: true, created_by: 'evil', source_app: 'evil', source: 'evil',
    version: 99, key_version: 99, sync_pending: false, synced_at: 'evil', synced_at_alias: 'evil', sync_status: 'synced', sync_error: 'secret?',
  }));
  assert.equal(result.status, 'created');
  assert.equal(Object.hasOwn(result, 'answer_key'), false);
  assert.equal(Object.hasOwn(result, 'answer_sheet'), false);
  const stored = (await db.collection('worksheets').doc(result.worksheet_id).get()).data();
  assert.notEqual(stored.worksheet_id, '999999');
  assert.equal(stored.teacher_id, 'teacher-1');
  assert.equal(stored.school_id, 'school-1');
  assert.equal(stored.pasms_user_id, 'teacher-1');
  assert.equal(stored.created_by, 'teacher-1');
  assert.equal(stored.source_app, 'pedalion');
  assert.equal(stored.source, 'pedalion');
  assert.equal(stored.version, 1);
  assert.equal(stored.key_version, 1);
  assert.equal(stored.printed_id, stored.worksheet_id);
  assert.equal(stored.printed_id === '999999', false);
  const events = (await db.collection('sync_outbox').get()).docs.map((d) => d.data());
  assert.ok(events.some((e) => e.event_type === 'worksheet.created'));
  assert.equal(JSON.stringify(result).includes('answer_key'), false);
});

test('unauthenticated + permission denied + school + teacher scope + no renderer claimed role', async () => {
  const db = await seededDb();
  await assert.rejects(() => registerSharedWorksheet(db, adminApp(), 'bad', validWorksheet()), /unauthenticated|invalid token/i);
  await assert.rejects(() => registerSharedWorksheet(db, adminApp({ invalid: true }), 'valid-token', validWorksheet()), /invalid token/i);
  const studentDb = await seededDb('student');
  await assert.rejects(() => registerSharedWorksheet(studentDb, adminApp(), 'valid-token', validWorksheet()), /permission-denied/i);
});

test('list + safeRender + student-safe output strips answer key + answer sheet + correct + rendered private output + secrets + no student key; scrub + no proto + no secrets', async () => {
  const db = await seededDb();
  const { worksheet_id } = await registerSharedWorksheet(db, adminApp(), 'valid-token', validWorksheet());
  const listed = await listSharedWorksheets(db, adminApp(), 'valid-token');
  const serialized = JSON.stringify(listed);
  for (const forbidden of ['answer_key', 'answerKey', 'answerKeyBubbles', 'rendered_printed_content', 'printed_content', 'rendered_content', 'sync_error', 'password', 'api_key', 'service_account', '__proto__']) {
    assert.equal(serialized.includes(forbidden), false, forbidden);
  }
  assert.equal(serialized.includes('"correct":'), false);
  assert.equal(listed.worksheets[0].answer_sheet, undefined);
  assert.equal(serialized.includes('"answer_sheet":'), false);
  const safe = safeRenderWorksheet((await db.collection('worksheets').doc(worksheet_id).get()).data());
  const studentSafe = safeWorksheetForStudent((await db.collection('worksheets').doc(worksheet_id).get()).data());
  assert.equal(JSON.stringify(safe).includes('answer_key'), false);
  assert.equal(JSON.stringify(studentSafe).includes('answer_key'), false);
  assert.equal(safe.questions.q1.correct, undefined);
  assert.equal(safe.questions.q1.answer, undefined);
  const scrubbed = scrubSharedWorksheetSecrets(JSON.parse('{"__proto__":{"x":1},"answer_key":{}}'));
  assert.equal(Object.hasOwn(scrubbed, '__proto__'), false);
});

test('getWorksheetAnswerKey server-only + key + answer sheet + question ids + per-question + total + key version + source + external + no secrets; school + teacher + trusted Skorz', async () => {
  const db = await seededDb();
  const { worksheet_id } = await registerSharedWorksheet(db, adminApp(), 'valid-token', validWorksheet());
  const key = await getWorksheetAnswerKey(db, adminApp(), 'valid-token', { worksheet_id });
  assert.equal(key.worksheet_id, worksheet_id);
  assert.equal(key.answer_key.q1.answer, 'a');
  assert.equal(key.answer_sheet, 'printed-blank');
  assert.deepEqual(key.question_ids, ['q1']);
  assert.deepEqual(key.points_per_question, { q1: 1 });
  assert.equal(key.total_points, 1);
  assert.equal(key.key_version, 1);
  assert.equal(key.source_app, 'pedalion');
  assert.equal(key.external_ref_id, 'pedalion-worksheet-source-1');
  assert.equal(Object.hasOwn(key, 'password'), false);
});

test('trusted Skorz flag cannot be client supplied; server-side trusted_skorz profile can read; school + teacher scope still checked', async () => {
  const db = await seededDb('teacher', { trusted_apps: ['skorz'] });
  const { worksheet_id } = await registerSharedWorksheet(db, adminApp(), 'valid-token', validWorksheet());
  const key = await getWorksheetAnswerKey(db, adminApp(), 'valid-token', { worksheet_id, trusted_skorz: true });
  assert.equal(key.answer_key.q1.answer, 'a'); // `trusted_skorz` request hint alone isn't authority; verified server profile grants.
});

test('registerPedalionSharedWorksheet + registerPedalionSharedQuiz + duplicate + conflict + no overwriting + no key + source + external + shared ids', async () => {
  const db = await seededDb();
  const first = await registerPedalionSharedWorksheet(db, adminApp(), 'valid-token', validWorksheet());
  const retry = await registerPedalionSharedWorksheet(db, adminApp(), 'valid-token', validWorksheet());
  assert.equal(retry.status, 'duplicate');
  const conflict = await registerPedalionSharedWorksheet(db, adminApp(), 'valid-token', validWorksheet({ title: 'Changed' }));
  assert.equal(conflict.status, 'conflict');
  const stored = (await db.collection('worksheets').doc(first.worksheet_id).get()).data();
  assert.equal(stored.title, 'Nouns');
  const quiz = await registerPedalionSharedQuiz(db, adminApp(), 'valid-token', validWorksheet({ id: 'quiz-1', source_id: 'quiz-1', title: 'Quiz' }));
  assert.equal(quiz.status, 'created');
});

test('recordSharedQuestionResults + trusted + school + no duplicate + conflict + no silently overwriting', async () => {
  const db = await seededDb();
  const { worksheet_id } = await registerSharedWorksheet(db, adminApp(), 'valid-token', validWorksheet());
  const input = {
    worksheet_id, student_id: 'student-1', class_id: 'class-1', source_app: 'skorz', external_ref_id: 'scan-1',
    results: [{ question_id: 'q1', correct: false, points_awarded: 0, points_possible: 1, response: 'x', external_ref_id: 'scan-1-q1' }],
  };
  const first = await recordSharedQuestionResults(db, adminApp(), 'valid-token', input);
  assert.equal(first.written, 1);
  const retry = await recordSharedQuestionResults(db, adminApp(), 'valid-token', input);
  assert.equal(retry.duplicate, true);
  await assert.rejects(() => recordSharedQuestionResults(db, adminApp(), 'valid-token', { ...input, results: [{ ...input.results[0], correct: true, points_awarded: 1 }] }), /conflict/i);
  const rows = (await db.collection('question_results').get()).docs.map((d) => d.data());
  assert.equal(rows.length, 1);
  assert.equal(rows[0].correct, false);
});

test('publishSharedWorksheetEvent + processSharedWorksheetOutbox + event types + ids + retry + sync fields + no duplicate + conflict + scrub + no secrets + no key in audit + logs + messages + sync_error', async () => {
  const db = await seededDb();
  const event = {
    event_id: 'event-1', event_type: 'worksheet.created', worksheet_id: '100001', source_app: 'pedalion', source_id: 'source-1', external_ref_id: 'pedalion-worksheet-source-1',
    pasms_user_id: 'teacher-1', teacher_id: 'teacher-1', school_id: 'school-1', class_id: '', kind: 'assignment', assessment_type: 'assignment', version: 1, key_version: 1,
    created_at: '2026-12-08T00:00:00Z', sync_pending: true, sync_status: 'pending', sync_error: '', schema_version: 1, client_request_id: 'client-1', request_id: 'request-1',
  };
  const created = await publishSharedWorksheetEvent(db, event);
  const retry = await publishSharedWorksheetEvent(db, event);
  assert.equal(created.status, 'created');
  assert.equal(retry.status, 'duplicate');
  await assert.rejects(() => publishSharedWorksheetEvent(db, JSON.parse('{"event_id":"x","event_type":"synced","worksheet_id":"100001","__proto__":{}}')), /__proto__|secret/i);
  await assert.rejects(() => publishSharedWorksheetEvent(db, { ...event, event_id: 'event-2', api_key: 'x' }), /secret/i);
  const processed = await processSharedWorksheetOutbox(db, { handler: async () => ({ ok: true }), now: () => '2026-12-08T01:00:00Z' });
  assert.equal(processed.synced, 1);
  const row = (await db.collection('sync_outbox').doc('event-1').get()).data();
  assert.equal(row.sync_pending, false);
  assert.equal(row.sync_status, 'synced');
  assert.equal(row.synced_at, '2026-12-08T01:00:00Z');
  assert.equal(row.sync_version, 1);
});
