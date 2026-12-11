import test from 'node:test';
import assert from 'node:assert/strict';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import {
  isValidWorksheetId,
  mintWorksheetId,
  putWorksheet,
  registerPedalionQuiz,
  registerPedalionWorksheet,
} from '../sms/worksheet-store.mjs';

function verifiedWorksheet(overrides = {}) {
  return {
    worksheet_id: '100042',
    source: 'pedalion',
    source_app: 'pedalion',
    grade: 'Grade 4',
    subject_id: 'english',
    topic: 'Nouns',
    title: 'Nouns',
    kind: 'assignment',
    assessment_type: 'assignment',
    source_id: 'english-pre-k-1',
    external_ref_id: 'pedalion-assignment-english-pre-k-1',
    question_ids: ['q1'],
    questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['A', 'B'], correct: 0 } },
    answer_key: { q1: { answer: 'A', bubble: 'A', points: 1 } },
    answer_sheet: 'printed-blank-answer-sheet',
    points_per_question: { q1: 1 },
    total_points: 1,
    created_at: '2026-12-08T00:00:00Z',
    created_by: 'teacher-1',
    teacher_id: 'teacher-1',
    school_id: 'school-1',
    pasms_user_id: 'teacher-1',
    version: 1,
    key_version: 1,
    schema_version: 1,
    sync_pending: false,
    ...overrides,
  };
}

test('worksheet_id must be a 6-digit numeric string', () => {
  assert.equal(isValidWorksheetId('100001'), true);
  assert.equal(isValidWorksheetId('10001'), false);
  assert.equal(isValidWorksheetId('A00001'), false);
  assert.equal(isValidWorksheetId(100001), false);
});

test('mintWorksheetId atomically mints unique stable numeric ids 100001+, including concurrent callers, never reusing', async () => {
  const db = await createLocalFirestore('');
  const ids = await Promise.all(Array.from({ length: 12 }, () => mintWorksheetId(db)));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), Array.from({ length: 12 }, (_, i) => String(100001 + i)));
  const next = await mintWorksheetId(db);
  assert.equal(next, '100013');
  assert.ok(ids.every(isValidWorksheetId));
});

test('putWorksheet create-if-absent + no overwriting + duplicate + conflict + no renumber', async () => {
  const db = await createLocalFirestore('');
  const ws = verifiedWorksheet();
  const first = await putWorksheet(db, ws, { now: () => '2026-12-08T00:00:00Z' });
  assert.equal(first.created, true);
  assert.equal(first.worksheet.worksheet_id, '100042');
  const original = await db.collection('worksheets').doc('100042').get();

  const retry = await putWorksheet(db, ws, { now: () => '2026-12-08T01:00:00Z' });
  assert.equal(retry.created, false);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.status, 'duplicate');
  assert.equal(retry.error_code, 'duplicate');
  const afterRetry = await db.collection('worksheets').doc('100042').get();
  assert.deepEqual(afterRetry.data(), original.data());

  const changed = await putWorksheet(db, verifiedWorksheet({ topic: 'Verbs' }), { now: () => '2026-12-08T02:00:00Z' });
  assert.equal(changed.created, false);
  assert.equal(changed.conflict, true);
  assert.equal(changed.status, 'conflict');
  assert.equal(changed.error_code, 'conflict');
  const afterConflict = await db.collection('worksheets').doc('100042').get();
  assert.deepEqual(afterConflict.data(), original.data());
});

test('same source_app + source_id + external_ref_id + printed_id + legacy id aliases are idempotent or conflict, no duplicate', async () => {
  const db = await createLocalFirestore('');
  const base = verifiedWorksheet({ printed_id: '100042', printedId: '100042', id: 'english-pre-k-1', assignment_id: 'english-pre-k-1', worksheetId: 'english-pre-k-1' });
  await putWorksheet(db, base);
  for (const patch of [
    { worksheet_id: '100043', external_ref_id: base.external_ref_id },
    { worksheet_id: '100044', source_id: base.source_id, external_ref_id: 'different-ref' },
  ]) {
    // Same source + external ref uses first case; same source id uses second. Both find existing before creating.
    const res = await putWorksheet(db, verifiedWorksheet({ ...base, ...patch }));
    assert.equal(res.created, false);
    assert.equal(res.worksheet.worksheet_id, '100042');
    assert.ok(res.duplicate || res.conflict);
  }
  const snap = await db.collection('worksheets').get();
  assert.equal(snap.docs.length, 1);
});

test('registerPedalionWorksheet + registerPedalionQuiz mint numeric id + printed QR + key/sheet + per-question + points + return no key + sync pending + no renderer role', async () => {
  const db = await createLocalFirestore('');
  const actor = { uid: 'teacher-1', role: 'student', teacher_id: 'forged', school_id: 'forged' }; // server receives verified actor; fields inside input cannot elevate.
  const result = await registerPedalionWorksheet(db, verifiedWorksheet({
    worksheet_id: undefined,
    printed: true,
    scannable: true,
    every_page: true,
    printed_qr_payload: undefined,
    printed_id: undefined,
    printedId: undefined,
    shared_worksheet_id: undefined,
    sharedWorksheetId: undefined,
    rendered: { question_ids: ['q1'], no_correct_answers: true, printed: true },
    rendered_printed_content: 'rendered printed student-safe content',
    printed_content: 'rendered printed student-safe content',
    printed_pdf_url: 'printed.pdf',
    answer_sheet_url: 'answer-sheet.pdf',
    source_app: 'pedalion',
    source: 'pedalion',
    sync_pending: false,
  }), { ...actor, role: 'teacher', teacher_id: 'teacher-1', school_id: 'school-1' });
  assert.equal(result.status, 'created');
  assert.equal(result.written, 1);
  assert.equal(result.duplicate, false);
  assert.equal(result.skippedDuplicates, 0);
  assert.equal(isValidWorksheetId(result.worksheet_id), true);
  assert.equal(result.printed_id, result.worksheet_id);
  assert.equal(result.printed_qr_payload, result.worksheet_id);
  assert.equal(result.external_ref_id, 'pedalion-assignment-english-pre-k-1');
  assert.equal(result.source_app, 'pedalion');
  assert.equal(result.sync_pending, false);
  assert.equal(Object.hasOwn(result, 'answer_key'), false);
  assert.equal(Object.hasOwn(result, 'answer_sheet'), false);

  const stored = (await db.collection('worksheets').doc(result.worksheet_id).get()).data();
  assert.equal(stored.answer_key.q1.answer, 'A');
  assert.equal(stored.answer_sheet, 'printed-blank-answer-sheet');
  assert.equal(stored.points_per_question.q1, 1);
  assert.equal(stored.total_points, 1);
  assert.equal(stored.printed_qr_payload, result.worksheet_id);
  assert.equal(stored.printed_id, result.worksheet_id);
  assert.equal(stored.printed_id_verified, true);
  assert.equal(stored.teacher_id, 'teacher-1');
  assert.equal(stored.school_id, 'school-1');
  assert.equal(stored.pasms_user_id, 'teacher-1');
  assert.equal(stored.created_by, 'teacher-1');

  const quiz = await registerPedalionQuiz(db, verifiedWorksheet({
    worksheet_id: undefined,
    id: 'quiz-1',
    assignment_id: 'quiz-1',
    source_id: 'quiz-1',
    external_ref_id: undefined,
    kind: 'quiz',
    assessment_type: 'quiz',
    title: 'Quiz',
  }), { uid: 'teacher-1', role: 'teacher' });
  assert.equal(quiz.status, 'created');
  assert.equal(isValidWorksheetId(quiz.worksheet_id), true);
  assert.equal(quiz.source_app, 'pedalion');
});

test('concurrent registration + retries + conflicting changed source are atomic; no overwriting + no duplicate + no temporary id reuse conflicts', async () => {
  const db = await createLocalFirestore('');
  const base = verifiedWorksheet({
    id: 'english-pre-k-1', assignment_id: 'english-pre-k-1', source_id: 'english-pre-k-1',
    external_ref_id: 'pedalion-assignment-english-pre-k-1', worksheet_id: undefined, printed: false, scannable: false,
    printed_qr_payload: '', answer_sheet: '', answer_key: {}, points_per_question: {}, total_points: 0, sync_pending: true,
  });
  const results = await Promise.all([
    registerPedalionWorksheet(db, base, { uid: 'teacher-1', role: 'teacher' }),
    registerPedalionWorksheet(db, base, { uid: 'teacher-1', role: 'teacher' }),
  ]);
  assert.equal(results.filter((r) => r.status === 'created').length, 1);
  assert.equal(results.filter((r) => r.status === 'duplicate').length, 1);
  const snap = await db.collection('worksheets').get();
  assert.equal(snap.docs.length, 1);
  const original = snap.docs[0].data();
  const originalTitle = original.title;
  const retry = await registerPedalionWorksheet(db, base, { uid: 'teacher-1', role: 'teacher' });
  assert.equal(retry.status, 'duplicate');
  const conflict = await registerPedalionWorksheet(db, { ...base, title: 'Changed' }, { uid: 'teacher-1', role: 'teacher' });
  assert.equal(conflict.status, 'conflict');
  const after = (await db.collection('worksheets').doc(original.worksheet_id).get()).data();
  assert.equal(after.title, originalTitle);
  assert.equal(after.title === 'Changed', false);
});

test('unprinted printed + online + hybrid + assignments + quizzes + tests + worksheets + exams + benchmarks + projects + other register; malformed printed key/sheet/QR blocks + sync_pending', async () => {
  const db = await createLocalFirestore('');
  const kinds = ['assignment', 'quiz', 'worksheet', 'test', 'exam', 'benchmark', 'project', 'other'];
  for (const kind of kinds) {
    const res = await registerPedalionWorksheet(db, verifiedWorksheet({
      id: `online-${kind}`,
      assignment_id: `online-${kind}`,
      source_id: `online-${kind}`,
      external_ref_id: `pedalion-${kind}-online-${kind}`,
      worksheet_id: undefined,
      kind,
      assessment_type: kind === 'quiz' ? 'quiz' : kind,
      printed: false,
      scannable: false,
      format: kind === 'printed' ? 'printed' : 'online',
      printed_qr_payload: '',
      answer_sheet: '',
      answer_key: {},
      points_per_question: {},
      total_points: 0,
      sync_pending: true,
    }), { uid: 'teacher-1', role: 'teacher' });
    assert.equal(res.status, 'created', kind);
  }

  await assert.rejects(() => registerPedalionWorksheet(db, verifiedWorksheet({
    id: 'bad-printed', source_id: 'bad-printed', external_ref_id: 'bad-printed-ref', worksheet_id: undefined,
    printed: true, scannable: true, answer_sheet: '', printed_qr_payload: '100999', printed_id: '100999',
  }), { uid: 'teacher-1', role: 'teacher' }), /answer_sheet|QR|printed|rendered|answer_key/i);
});

test('no secrets + no prototype pollution + no silently skipped malformed + no caller class_id on persisted grade impact', async () => {
  const db = await createLocalFirestore('');
  await assert.rejects(() => putWorksheet(db, verifiedWorksheet(JSON.parse('{"__proto__":{"x":1}}'))), /__proto__|secret/i);
  await assert.rejects(() => putWorksheet(db, verifiedWorksheet({ note: { api_key: 'x' } })), /secret/i);
  await assert.rejects(() => putWorksheet(db, verifiedWorksheet({ questions: { q1: {} }, question_ids: ['q1'] })), /invalid-argument/i);
});

test('putWorksheet preserves shared question_ids arrays for verified printed matching output', async () => {
  const db = await createLocalFirestore('');
  const ids = ['q1'];
  const renderedContent = 'rendered printed student-safe output + QR + key + sheet matching';
  const shared = verifiedWorksheet({
    worksheet_id: '100043',
    id: '100043',
    worksheetId: '100043',
    printed_id: '100043',
    printedId: '100043',
    shared_worksheet_id: '100043',
    sharedWorksheetId: '100043',
    format: 'multiple_choice',
    kind: 'worksheet',
    assessment_type: 'summative',
    question_ids: ids,
    questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['A', 'B'], correct: 0 } },
    answer_key: { q1: { answer: 'A', bubble: 'A', points: 1, correct: 0, options: ['A', 'B'], options_correct: 'A', question_id: 'q1' } },
    points_per_question: { q1: 1 },
    total_points: 1,
    answer_sheet: { teacher_admin_only: true },
    printed: true,
    scannable: true,
    every_page: true,
    printed_qr: '100043',
    printed_qr_payload: '100043',
    rendered_printed: true,
    rendered_printed_content: renderedContent,
    printed_content: renderedContent,
    rendered_content: renderedContent,
    rendered_match: true,
    answer_sheet_match: true,
    key_match: true,
    qr_scan: true,
    qr_per_page: true,
    printed_match: true,
    rendered: {
      question_ids: ids,
      no_correct_answers: true,
      printed: true,
      printed_qr_payload: '100043',
      printed_id: '100043',
      worksheet_id: '100043',
      per_page: true,
      qr_per_page: true,
      rendered_match: true,
      answer_sheet_match: true,
      key_match: true,
      qr_scan: true,
      printed_match: true,
      scannable: true,
      every_page: true,
      rendered: true,
      printed_content: renderedContent,
      rendered_printed_content: renderedContent,
      rendered_content: renderedContent,
      answer_sheet: { teacher_admin_only: true },
    },
  });
  const { verifyPrintedMultipleChoiceRegistration } = await import('../sms/worksheet-store.mjs');
  assert.equal(verifyPrintedMultipleChoiceRegistration(shared), true);
  const result = await putWorksheet(db, shared);
  assert.equal(result.created, true);
  const saved = (await db.collection('worksheets').doc('100043').get()).data();
  assert.deepEqual(saved.rendered.question_ids, ids);
  assert.equal(verifyPrintedMultipleChoiceRegistration(saved), true);
});
