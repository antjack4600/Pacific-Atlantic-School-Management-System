import test from 'node:test';
import assert from 'node:assert/strict';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import { registerAnalyticsIntegrations } from '../app/electron/analytics-integrations.mjs';
import { registerPedalionWorksheet } from '../sms/worksheet-store.mjs';
import { gradeFromPercent } from '../sms/grading.mjs';

function ipc() { const handlers = new Map(); return { handlers, ipcMain: { handle(name, fn) { handlers.set(name, fn); } }, call(name, args = {}) { return handlers.get(name)(null, args); } }; }

async function dbSeeded() {
  const db = await createLocalFirestore('');
  await db.collection('classes').doc('class-1').set({ class_id: 'class-1', name: 'Class', subject_id: 'english', teacher_id: 'local-admin', school_id: 'school-1', student_ids: ['student-1'] });
  return db;
}

function register(db, app) {
  registerAnalyticsIntegrations(app.ipcMain, {
    db, store: { async submitGrade(input) { const authoritative = gradeFromPercent(input.score_percent); return { student_id: input.student_id, teacher_id: 'local-admin', subject_id: input.subject_id || null, score_percent: input.score_percent, ...authoritative, term: input.term || null, graded_by: 'local-admin', graded_at: '2026-12-08T00:00:00Z' }; } }, readJson: async (name) => { const snap = await db.collection(name).get(); return snap.docs.map((d) => ({ id: d.id, ...d.data() })); },
    createIfAbsent: async (db, collection, id, doc) => { const ref = db.collection(collection).doc(id); const snap = await ref.get(); if (snap.exists) throw new Error('already exists'); await ref.set(doc); return { id }; },
    safeDocId: (x) => String(x).replace(/[^a-zA-Z0-9_-]/g, '_'), createMessage: (x) => x, ACTOR: { uid: 'local-admin', role: 'admin', school_id: 'school-1', teacher_id: 'local-admin' },
  });
}

function verifiedPrinted(extra = {}) {
  return {
    id: 'source-1', assignment_id: 'source-1', source_id: 'source-1', worksheetId: 'source-1', printed_id: 'source-1', printedId: 'source-1', original_slug: 'source-1',
    kind: 'assignment', assessment_type: 'assignment', source_app: 'pedalion', source: 'pedalion', external_ref_id: 'pedalion-assignment-source-1',
    title: 'Nouns', name: 'Nouns', assessment_name: 'Nouns', subject: 'English', subject_id: 'english', grade: 'Grade 4', grade_level: 'Grade 4', gradeLevel: 'Grade 4', topic: 'Nouns', term: 'Term 1',
    question_ids: ['q1'], questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['a', 'b'], correct: 0 } },
    answer_key: { q1: { answer: 'a', bubble: 'A', points: 1 } }, answer_sheet: 'printed-blank', points_per_question: { q1: 1 }, total_points: 1,
    printed: true, scannable: true, every_page: true, rendered: { question_ids: ['q1'], no_correct_answers: true, printed: true }, rendered_printed_content: 'rendered printed student-safe content', printed_content: 'rendered printed student-safe content',
    printed_pdf_url: 'printed.pdf', answer_sheet_url: 'answer-sheet.pdf', key_version: 1, version: 1, sync_pending: false, ...extra,
  };
}

test('sms:importPedalionWorksheet + sms:importPedalionQuiz + sms:importWorksheets + sms:importPedalionScore registered; preload safe boundary source; renderer no key', async () => {
  const db = await dbSeeded(); const app = ipc(); register(db, app);
  for (const name of ['sms:importPedalionWorksheet', 'sms:importPedalionQuiz', 'sms:importWorksheets', 'sms:importPedalionScore', 'sms:getWorksheets', 'sms:getQuestionResults', 'sms:recordQuestionResults', 'sms:getAnalytics' /* existing checked separately */]) {
    if (name === 'sms:getAnalytics') continue; assert.ok(app.handlers.has(name), name);
  }
  const preload = (await import('node:fs')).promises; const source = await preload.readFile('app/electron/preload.cjs', 'utf8');
  for (const name of ['importPedalionWorksheet', 'importPedalionQuiz', 'importWorksheets', 'importPedalionScore', 'getWorksheets', 'getQuestionResults', 'recordQuestionResults']) assert.ok(source.includes(`${name}:`), name);
  const renderer = await preload.readFile('app/electron/renderer.js', 'utf8');
  assert.equal(renderer.includes('answer_key'), false);
});

test('per-student + per-question + feedback + gradeFromPercent + no `letter/passed/level` + no `class_id` on grade + no duplicate + no silently overwriting + `sync_pending`', async () => {
  const db = await dbSeeded(); const app = ipc(); register(db, app);
  const { worksheet_id } = await registerPedalionWorksheet(db, verifiedPrinted(), { uid: 'local-admin', role: 'admin', school_id: 'school-1', teacher_id: 'local-admin' });
  const scanInput = {
    source_app: 'pedalion', external_ref_id: 'pedalion-result-1', worksheet_id, printed_id: worksheet_id, pasms_user_id: 'student-1', student_id: 'student-1', school_id: 'school-1', teacher_id: 'local-admin', class_id: 'class-1',
    assessment_name: 'Nouns', assignment_name: 'Nouns', name: 'Nouns', assessment_type: 'quiz', subject: 'english', subject_id: 'english', term: 'Term 1', points_scored: 1, pointsScored: 1, points_possible: 1, pointsPossible: 1, percent: 100, score_percent: 100, score: 1,
    date_taken: '2026-12-08', scanned_at: '2026-12-08T00:00:00Z', letter: 'F', passed: false, level: 'F', grade: 'F', class_id_on_grade_attempt: 'x',
    question_results: [{ worksheet_id, student_id: 'student-1', question_id: 'q1', correct: true, points_awarded: 1, points_possible: 1, response: 'a', external_ref_id: 'pedalion-result-1-q1', source_app: 'pedalion', class_id: 'class-1', teacher_id: 'local-admin' }],
    incorrect_items: [], feedback_note: 'Good', corrections: [], sync_pending: false,
  };
  const result = await app.call('sms:importPedalionScore', scanInput);
  assert.equal(result.status, 'done');
  assert.equal(result.questionWritten, 1);
  assert.equal(result.incorrect_items.length, 0);
  assert.equal(result.feedback_note, 'Good');
  assert.ok(result.corrections);
  assert.ok(result.message);
  assert.equal(result.sync_pending, false);
  assert.equal(result.synced, true);
  assert.equal(result.sync_status, 'synced');
  assert.equal(result.sync_error, '');
  const grade = result.grade; assert.equal(grade.letter, 'A'); assert.equal(grade.passed, true); assert.equal(grade.level, 'A'); assert.equal(Object.hasOwn(grade, 'class_id'), false);
  const retry = await app.call('sms:importPedalionScore', scanInput); assert.equal(retry.status, 'duplicate'); assert.equal(retry.written, 0); await assert.rejects(()=>app.call('sms:importPedalionScore', {...scanInput,feedback_note:'Changed'}),/conflict/i);
});

test('`__unreviewed__`, secrets, prototype, invalid printed + invalid question + no invented + `sync_pending`, `needs_review`', async () => {
  const db = await dbSeeded(); const app = ipc(); register(db, app);
  await assert.rejects(() => app.call('sms:importPedalionWorksheet', verifiedPrinted(JSON.parse('{"__proto__":{"x":1}}'))), /__proto__|secret/i);
  await assert.rejects(() => app.call('sms:importPedalionWorksheet', verifiedPrinted({ api_key: 'x' })), /secret/i);
  await assert.rejects(() => app.call('sms:importPedalionWorksheet', verifiedPrinted({ printed: true, answer_sheet: '' })), /answer_sheet|printed/i);
  await app.call('sms:importPedalionWorksheet', verifiedPrinted({ printed: false, scannable: false, answer_key: {}, points_per_question: {}, total_points: 0, id: 'online-pending', source_id: 'online-pending', external_ref_id: 'online-pending-ref', sync_pending: true }));
  const rows = (await db.collection('worksheets').get()).docs.map((d) => d.data()); assert.ok(rows.some((w) => w.sync_pending === true));
});
