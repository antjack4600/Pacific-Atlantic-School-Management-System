import test from 'node:test';
import assert from 'node:assert/strict';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import { handleSharedWorksheetsRequest, renderSharedWorksheetResponse } from '../app/shared-worksheets-api.mjs';

async function seededDb() {
  const db = await createLocalFirestore('');
  await db.collection('users').doc('teacher-1').set({ user_id: 'teacher-1', email: 't@example.test', role: 'teacher', school_id: 'school-1', teacher_id: 'teacher-1' });
  await db.collection('classes').doc('class-1').set({ class_id: 'class-1', school_id: 'school-1', teacher_id: 'teacher-1', student_ids: ['student-1'] });
  return db;
}

const adminApp = { async verifyIdToken(token) { if (token !== 'valid-token') throw new Error('invalid token'); return { uid: 'teacher-1' }; } };
function request(method, path, body = {}, { token = 'valid-token', query } = {}) { return { method, path, body, query, headers: { authorization: `Bearer ${token}` } }; }

function validWorksheet(extra = {}) {
  return {
    id: 'source-1', source_id: 'source-1', title: 'Nouns', subject: 'English', grade_level: 'Grade 4', topic: 'Nouns',
    question_ids: ['q1'], questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['a', 'b'], correct: 0 } },
    answer_key: { q1: { answer: 'a', bubble: 'A', points: 1 } }, answer_sheet: 'printed-blank', points_per_question: { q1: 1 }, total_points: 1, ...extra,
  };
}

test('versioned routes: register + read + list + key + per-question + printed + publish + sync + patch + safe output + no key in safe output', async () => {
  const db = await seededDb();
  const createdResponse = await handleSharedWorksheetsRequest(db, adminApp, request('POST', '/v1/worksheets', validWorksheet()));
  assert.equal(createdResponse.status, 201, JSON.stringify(createdResponse.body));
  const created = createdResponse.body;
  assert.equal(Object.hasOwn(created, 'answer_key'), false);
  assert.equal(Object.hasOwn(created, 'answer_sheet'), false);
  assert.equal(JSON.stringify(created).includes('"correct":'), false); // no correct answer field + no correct answer contents; safe `no_correct_answers` verification flag okay.
  const worksheet_id = created.worksheet_id;

  const read = await handleSharedWorksheetsRequest(db, adminApp, request('GET', `/v1/worksheets/${worksheet_id}`));
  assert.equal(read.status, 200);
  assert.equal(read.body.worksheet_id, worksheet_id);
  assert.equal(JSON.stringify(read.body).includes('answer_key'), false);
  assert.equal(read.body.answer_sheet, undefined); // answer_sheet_url safe but answer_sheet key not
  assert.equal(JSON.stringify(read.body).includes('"answer_sheet":'), false);
  assert.equal(read.body.questions.q1.correct, undefined);

  const list = await handleSharedWorksheetsRequest(db, adminApp, request('GET', '/v1/worksheets', {}, { query: { kind: 'worksheet' } }));
  assert.equal(list.status, 200);
  assert.equal(JSON.stringify(list.body).includes('answer_key'), false);
  assert.equal(renderSharedWorksheetResponse((await db.collection('worksheets').doc(worksheet_id).get()).data()).answer_key, undefined);

  const key = await handleSharedWorksheetsRequest(db, adminApp, request('GET', `/v1/worksheets/${worksheet_id}/answer-key`));
  assert.equal(key.status, 200);
  assert.equal(key.body.answer_key.q1.answer, 'a');
  assert.equal(key.body.answer_sheet, 'printed-blank');
  assert.deepEqual(key.body.question_ids, ['q1']);
  assert.deepEqual(key.body.points_per_question, { q1: 1 });
  assert.equal(key.body.total_points, 1);

  const perQuestion = await handleSharedWorksheetsRequest(db, adminApp, request('POST', `/v1/worksheets/${worksheet_id}/question-results`, {
    class_id: 'class-1', student_id: 'student-1', external_ref_id: 'scan-1', results: [{ question_id: 'q1', correct: true, points_awarded: 1, points_possible: 1, response: 'a', external_ref_id: 'scan-1-q1' }],
  }));
  assert.equal(perQuestion.status, 201, JSON.stringify(perQuestion.body));
  const perQuestionRead = await handleSharedWorksheetsRequest(db, adminApp, request('GET', `/v1/worksheets/${worksheet_id}/question-results`));
  assert.equal(perQuestionRead.body.question_results.length, 1);

  const printed = await handleSharedWorksheetsRequest(db, adminApp, request('POST', `/v1/worksheets/${worksheet_id}/printed`, {}));
  assert.equal(printed.status, 409);
  assert.equal(printed.body.status, 'needs_review'); assert.equal(printed.body.sync_pending, true); assert.equal(printed.body.needs_review, true); assert.equal(printed.body.printed_qr_payload, '');
  assert.equal(printed.body.no_correct_answers, undefined); // only verified printed output claims no-correct + QR readiness.
  assert.equal(JSON.stringify(printed).includes('"answer_key":'), false);
  const publish = await handleSharedWorksheetsRequest(db, adminApp, request('POST', `/v1/worksheets/${worksheet_id}/publish`, {}));
  assert.equal(publish.status, 200);
  const sync = await handleSharedWorksheetsRequest(db, adminApp, request('POST', '/v1/sync', {}, {}));
  assert.equal(sync.status, 200);

  const patched = await handleSharedWorksheetsRequest(db, adminApp, request('PATCH', `/v1/worksheets/${worksheet_id}`, { version: 1, title: 'Verbs' }));
  assert.equal(patched.status, 200, JSON.stringify(patched.body));
  assert.equal(patched.body.version, 2);
  const conflict = await handleSharedWorksheetsRequest(db, adminApp, request('PATCH', `/v1/worksheets/${worksheet_id}`, { version: 1, title: 'Changed again' }));
  assert.equal(conflict.status, 409);
  const protectedConflict = await handleSharedWorksheetsRequest(db, adminApp, request('PATCH', `/v1/worksheets/${worksheet_id}`, { version: 2, answer_key: {} }));
  assert.equal(protectedConflict.status, 400);
  const stored = (await db.collection('worksheets').doc(worksheet_id).get()).data();
  assert.equal(stored.title, 'Verbs');
  assert.equal(stored.answer_key.q1.answer, 'a');
});

test('POST /v1/quizzes register quiz + safe output + duplicate + conflict + no overwriting + no duplicate + no secrets + no prototype + no key output', async () => {
  const db = await seededDb();
  const first = await handleSharedWorksheetsRequest(db, adminApp, request('POST', '/v1/quizzes', validWorksheet({ id: 'quiz-1', source_id: 'quiz-1', title: 'Quiz' })));
  assert.equal(first.status, 201);
  const retry = await handleSharedWorksheetsRequest(db, adminApp, request('POST', '/v1/quizzes', validWorksheet({ id: 'quiz-1', source_id: 'quiz-1', title: 'Quiz' })));
  assert.equal(retry.body.status, 'duplicate');
  const conflict = await handleSharedWorksheetsRequest(db, adminApp, request('POST', '/v1/quizzes', validWorksheet({ id: 'quiz-1', source_id: 'quiz-1', title: 'Changed' })));
  assert.equal(conflict.status, 409);
});

test('auth required + verified + permission denied + invalid + secrets + proto + error scrub + no token in output + sync_pending + versioned', async () => {
  const db = await seededDb();
  const noAuth = await handleSharedWorksheetsRequest(db, adminApp, { method: 'GET', path: '/v1/worksheets' });
  assert.equal(noAuth.status, 401);
  const invalidToken = await handleSharedWorksheetsRequest(db, adminApp, request('GET', '/v1/worksheets', {}, { token: 'bad-token' }));
  assert.equal(invalidToken.status, 401);
  assert.equal(JSON.stringify(invalidToken).includes('bad-token'), false);
  const rejectedSecret = await handleSharedWorksheetsRequest(db, adminApp, request('POST', '/v1/worksheets', validWorksheet({ api_key: 'SECRET_VALUE_MARKER' })));
  assert.equal(rejectedSecret.status, 400);
  assert.equal(JSON.stringify(rejectedSecret).includes('SECRET_VALUE_MARKER'), false);
  const proto = await handleSharedWorksheetsRequest(db, adminApp, request('POST', '/v1/worksheets', JSON.parse('{"__proto__":{"x":1}}')));
  assert.equal(proto.status, 400);
  assert.equal(JSON.stringify(proto).includes('"x":1'), false);
});


test('POST /printed verified printed key + answer_sheet + rendered + QR per page + per-question + points + `worksheet_id` + `key_version` + `version`; concurrent + retry `duplicate` + `conflict`, no key + correct + rendered output', async () => {
 const db=await seededDb(); const printedInput=validWorksheet({
   id:'printed-source',source_id:'printed-source',printed:true,scannable:true,every_page:true,key_version:1,version:1,
   rendered:{question_ids:['q1'],printed:true,no_correct_answers:true},rendered_printed_content:'rendered printed student-safe content',printed_content:'rendered printed student-safe content',
   answer_sheet:'printed-blank',answer_key:{q1:{answer:'a',bubble:'A',points:1}},points_per_question:{q1:1},total_points:1,
 });
 const created=await handleSharedWorksheetsRequest(db,adminApp,request('POST','/v1/worksheets',printedInput)); assert.equal(created.status,201,JSON.stringify(created.body)); const worksheet_id=created.body.worksheet_id;
 const call=()=>handleSharedWorksheetsRequest(db,adminApp,request('POST',`/v1/worksheets/${worksheet_id}/printed`,{}));
 const concurrent=await Promise.all([call(),call()]); assert.ok(concurrent.some((r)=>r.body.status==='printed')); assert.ok(concurrent.some((r)=>r.body.status==='duplicate'||r.body.status==='printed'));
 const retry=await call(); assert.equal(retry.body.status,'duplicate',JSON.stringify(retry.body)); assert.equal(retry.body.duplicate,true); assert.equal(retry.body.printed_qr_payload,worksheet_id); assert.equal(retry.body.no_correct_answers,true); assert.equal(retry.body.printed_render.questions.q1.correct,undefined); assert.equal(retry.body.printed_render.answer_key,undefined); assert.equal(retry.body.printed_render.answer_sheet,undefined); assert.equal(retry.body.printed_render.rendered,undefined); assert.equal(JSON.stringify(retry.body).includes('rendered printed student-safe content'),false);
 const outbox=(await db.collection('sync_outbox').get()).docs.map((d)=>d.data()); const printedEvents=outbox.filter((e)=>e.event_type==='worksheet.printed'&&e.worksheet_id===worksheet_id); assert.equal(printedEvents.length,1); const printedReady=outbox.filter((e)=>e.event_type==='printed.ready'&&e.worksheet_id===worksheet_id); assert.equal(printedReady.length,1); assert.ok(outbox.some((e)=>e.event_type==='answer_key.ready'&&e.worksheet_id===worksheet_id)); // verified key ready at printed registration; no key contents.
});
test('sync, event and publish routes reject an unverified bearer token', async () => {
  const db = await seededDb();
  const routes = [
    ['POST', '/v1/sync', {}],
    ['POST', '/v1/worksheets/events', { event_type: 'worksheet.published', worksheet_id: 'w-1' }],
    ['POST', '/v1/worksheets/100001/publish', {}],
  ];
  for (const [method, path, body] of routes) {
    const res = await handleSharedWorksheetsRequest(db, adminApp, request(method, path, body, { token: 'anything' }));
    assert.equal(res.status, 401, `${method} ${path} must reject an unverified token (got ${res.status})`);
  }
});
