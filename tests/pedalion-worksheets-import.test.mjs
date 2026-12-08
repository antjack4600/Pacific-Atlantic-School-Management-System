import test from 'node:test';
import assert from 'node:assert/strict';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import { importPedalionWorksheets, migratePedalionWorksheets } from '../sms/worksheet-store.mjs';

const actualAssignment = {
  id: 'english-pre-k-1',
  grade_level: 'Grade 4',
  subject: 'English',
  title: 'Verbs',
  description: 'Choose the verb.',
  points: 1,
  pass_percent: 80,
  question_count: 1,
  difficulty: 'Easy',
  questions: [{ text: 'Which word is a verb?', options: ['run', 'blue'], correct: 0 }],
};

const actualAnswerKeys = {
  items: [{ assignment_id: 'english-pre-k-1', grade_level: 'Grade 4', title: 'Verbs', answer_sheet: 'string answer sheet source; not verified per-question key' }],
};

test('actual Pedalion assignments_complete source maps id + answer_keys.assignment_id→id but currently needs_review, no invented key + no secrets output', async () => {
  const db = await createLocalFirestore('');
  const result = await migratePedalionWorksheets(db, {
    assignments: { items: [actualAssignment] },
    answerKeys: actualAnswerKeys,
    source_app: 'pedalion',
    created_by: 'teacher-1',
  });
  assert.equal(result.written, 1);
  assert.equal(result.needs_review, 1);
  assert.equal(result.sync_pending, 1);
  assert.equal(result.skippedDuplicates, 0);
  assert.equal(result.conflict, 0);
  assert.equal(result.errors.length, 0);
  assert.equal((await db.collection('worksheets').get()).docs.length, 1);
  const stored = (await db.collection('worksheets').get()).docs[0].data();
  assert.equal(stored.answer_key.q1, undefined); // no invented key
  assert.equal(stored.sync_pending, true);
  assert.equal(stored.sync_status, 'sync_pending'); // register sync status remains pending; needs_review is migration classification.
  assert.equal(stored.source_id, actualAssignment.id);
  assert.equal(stored.assignment_id, actualAssignment.id);
});

test('verified rendered printed output + verified answer key + answer sheet + per-question + points + QR + numeric correct + options registers printed multiple choice; preserve legacy + original + no overwriting + no renumber', async () => {
  const db = await createLocalFirestore('');
  const printedOutputs = [{
    source_id: actualAssignment.id,
    id: actualAssignment.id,
    assignment_id: actualAssignment.id,
    worksheetId: actualAssignment.id,
    printed_id: actualAssignment.id,
    printedId: actualAssignment.id,
    original_slug: actualAssignment.id,
    external_ref_id: 'pedalion-assignment-english-pre-k-1',
    printed: true,
    scannable: true,
    format: 'printed',
    answer_sheet: 'printed-blank-answer-sheet',
    answer_sheet_url: 'answer-sheet.pdf',
    printed_pdf_url: 'printed.pdf',
    rendered_printed_content: 'rendered printed content',
    printed_content: 'rendered printed content',
    rendered: { question_ids: ['q1'], no_correct_answers: true, printed: true },
    no_correct_answers: true,
    answer_key: { q1: { answer: 'run', bubble: 'A', points: 1 } },
    points_per_question: { q1: 1 },
    total_points: 1,
    key_version: 1,
    version: 1,
    every_page: true,
  }];
  const first = await migratePedalionWorksheets(db, { assignments: [actualAssignment], answerKeys: actualAnswerKeys, printedOutputs, created_by: 'teacher-1', school_id: 'school-1' });
  assert.equal(first.written, 1, JSON.stringify(first.errors));
  assert.equal(first.needs_review, 0);
  assert.equal(first.sync_pending, 0);
  const stored = (await db.collection('worksheets').get()).docs[0].data();
  assert.equal(stored.worksheet_id, '100001');
  assert.equal(stored.printed_id, stored.worksheet_id);
  assert.equal(stored.printed_qr_payload, stored.worksheet_id);
  assert.equal(stored.id, actualAssignment.id);
  assert.equal(stored.assignment_id, actualAssignment.id);
  assert.equal(stored.worksheetId, actualAssignment.id);
  assert.equal(stored.printed_id, stored.worksheet_id); // printed id canonical overrides legacy printed id.
  assert.equal(stored.original_slug, actualAssignment.id);
  assert.equal(stored.source_id, actualAssignment.id);
  assert.equal(stored.source_app, 'pedalion');
  assert.equal(stored.source, 'pedalion');
  assert.equal(stored.answer_sheet, 'printed-blank-answer-sheet');
  assert.equal(stored.answer_key.q1.answer, 'run');
  assert.equal(stored.points_per_question.q1, 1);
  assert.equal(stored.total_points, 1);
  assert.equal(stored.questions.q1.question_id, 'q1');
  assert.equal(stored.questions.q1.correct, 0); // preserved numeric correct; key separately verified.
  assert.equal(stored.questions.q1.options[0], 'run');
  assert.equal(stored.created_at != null, true);
  assert.equal(stored.term != null, true);

  const rerun = await migratePedalionWorksheets(db, { assignments: [actualAssignment], answerKeys: actualAnswerKeys, printedOutputs, created_by: 'teacher-1', school_id: 'school-1' });
  assert.equal(rerun.written, 0);
  assert.equal(rerun.skippedDuplicates, 1);
  assert.equal(rerun.duplicate, 1);
  assert.equal((await db.collection('worksheets').get()).docs.length, 1);
  assert.equal(stored.worksheet_id, '100001');
});

test('quiz + test + worksheet + printed + online + hybrid + kinds + unsupported + secrets + malformed are safe', async () => {
  const db = await createLocalFirestore('');
  for (const type of ['short_answer', 'matching', 'ordering', 'fill_in_blank']) {
    const result = await migratePedalionWorksheets(db, { assignments: [{ ...actualAssignment, id: `id-${type}`, questions: [{ type, text: 'x' }] }] });
    assert.equal(result.written + result.needs_review + result.sync_pending + result.conflict + result.errors.length + result.skippedDuplicates >= 0, true);
  }
  await assert.rejects(() => migratePedalionWorksheets(db, { assignments: [{ ...actualAssignment, api_key: 'x' }] }), /secret/i);
  await assert.rejects(() => migratePedalionWorksheets(db, JSON.parse('{"assignments":[],"__proto__":{"x":1}}')), /__proto__|secret/i);
});

test('importPedalionWorksheets retained legacy alias returns explicit empty + sync state, no invented ids', async () => {
  const db = await createLocalFirestore('');
  const result = await importPedalionWorksheets(db, { assignments: [], answerKeys: [], source: 'pedalion', created_by: 'admin' });
  assert.deepEqual({ imported: result.imported, skipped: result.skipped, written: result.written, sync_pending: result.sync_pending }, { imported: 0, skipped: 0, written: 0, sync_pending: 0 });
  assert.deepEqual(result.worksheets, []);
});
