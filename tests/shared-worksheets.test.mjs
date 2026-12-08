import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canonicalQrPayload,
  mintPrintedQrPayload,
  normalizePedalionAssignment,
  normalizePedalionQuiz,
  normalizeSharedWorksheet,
  rejectSharedWorksheetSecrets,
  stableSourceRefId,
  verifyPrintedMultipleChoice,
  worksheetDocId,
} from '../sms/shared-worksheets.mjs';

const verifiedQuestion = {
  question_id: 'q1',
  type: 'multiple_choice',
  text: 'Which word is a noun?',
  options: ['Run', 'Happy', 'Dog', 'Quickly'],
  correct: 2,
};

const verifiedKey = { answer: 'Dog', bubble: 'C', points: 1 };
const rendered = { question_ids: ['q1'], rendered_question_ids: ['q1'], printed: true, no_correct_answers: true };

test('canonical printed QR payload is only the numeric shared worksheet_id', () => {
  assert.equal(mintPrintedQrPayload('100042'), '100042');
  assert.equal(canonicalQrPayload('100042'), '100042');
  assert.throws(() => mintPrintedQrPayload('grade-4-english-long-e-sort-easy'), /worksheet_id/i);
  assert.throws(() => mintPrintedQrPayload('10042'), /worksheet_id/i);
  assert.throws(() => mintPrintedQrPayload('100042\nDog'), /worksheet_id/i);
});

test('numeric Pedalion correct maps to verified options[correct] key only with rendered + point match', () => {
  assert.equal(verifyPrintedMultipleChoice(verifiedQuestion, verifiedKey, 1, rendered), true);
  assert.throws(() => verifyPrintedMultipleChoice(verifiedQuestion, verifiedKey, 1, {}), /rendered/i);
  assert.throws(() => verifyPrintedMultipleChoice({ ...verifiedQuestion, correct: -1 }, verifiedKey, 1, rendered), /correct/i);
  assert.throws(() => verifyPrintedMultipleChoice({ ...verifiedQuestion, correct: verifiedQuestion.options.length }, verifiedKey, 1, rendered), /correct/i);
  assert.throws(() => verifyPrintedMultipleChoice({ ...verifiedQuestion, correct: '1' }, verifiedKey, 1, rendered), /correct/i);
  assert.throws(() => verifyPrintedMultipleChoice(verifiedQuestion, { ...verifiedKey, answer: 'Run' }, 1, rendered), /answer|key/i);
  assert.throws(() => verifyPrintedMultipleChoice(verifiedQuestion, verifiedKey, 2, rendered), /points/i);
});

test('normalizePedalionAssignment maps verified actual Pedalion shape additively without invented key or points', () => {
  const out = normalizePedalionAssignment({
    id: 'english-pre-k-1',
    assignment_id: 'english-pre-k-1',
    worksheetId: 'english-pre-k-1',
    printed_id: 'english-pre-k-1',
    title: 'Nouns',
    name: 'Nouns',
    subject: 'English',
    grade_level: 'Grade 4',
    gradeLevel: 'Grade 4',
    grade: 'Grade 4',
    topic: 'Nouns',
    points: 1,
    question_count: 1,
    questions: [verifiedQuestion],
    answer_sheet: 'verified-printed-answer-sheet',
    created_at: '2026-12-08T00:00:00Z',
  }, {
    worksheet_id: '100042',
    source_app: 'pedalion',
    source_id: 'english-pre-k-1',
    external_ref_id: 'pedalion-assignment-english-pre-k-1',
    kind: 'assignment',
    printed_id: '100042',
    answer_key: { q1: verifiedKey },
    answer_sheet: 'printed-blank-answer-sheet',
    points_per_question: { q1: 1 },
    total_points: 1,
    rendered,
    printed: true,
    scannable: true,
  });

  assert.equal(out.worksheet_id, '100042');
  assert.equal(out.printed_id, '100042');
  assert.equal(out.source_app, 'pedalion');
  assert.equal(out.source, 'pedalion');
  assert.equal(out.kind, 'assignment');
  assert.equal(out.assessment_type, 'assignment');
  assert.equal(out.source_id, 'english-pre-k-1');
  assert.equal(out.worksheetId, 'english-pre-k-1');
  assert.equal(out.original_slug, 'english-pre-k-1');
  assert.equal(out.external_ref_id, 'pedalion-assignment-english-pre-k-1');
  assert.equal(out.title, 'Nouns');
  assert.equal(out.subject_id, 'english');
  assert.equal(out.question_ids[0], 'q1');
  assert.equal(out.questions.q1.options[2], 'Dog');
  assert.equal(out.answer_key.q1.answer, 'Dog');
  assert.equal(out.answer_sheet, 'printed-blank-answer-sheet');
  assert.equal(out.points_per_question.q1, 1);
  assert.equal(out.total_points, 1);
  assert.equal(out.printed_qr_payload, '100042');
  assert.equal(out.scannable, true);
  assert.equal(out.sync_pending, false);
});

test('unsupported printed question types remain needs_review + sync_pending and preserve rendered + key + points', () => {
  for (const type of ['short_answer', 'matching', 'ordering', 'fill_in_blank']) {
    const out = normalizePedalionAssignment({
      id: `id-${type}`,
      title: type,
      subject: 'English',
      grade_level: 'Grade 4',
      questions: [{ question_id: 'q1', type, text: '...' }],
    }, {
      worksheet_id: '100042',
      kind: 'assignment',
      printed: true,
      rendered,
      printed_content: 'rendered printed content',
      answer_key: { q1: { answer: '...', points: 1 } },
      points_per_question: { q1: 1 },
      total_points: 1,
    });
    assert.equal(out.questions.q1.type, type);
    assert.equal(out.needs_review, true);
    assert.equal(out.sync_pending, true);
    assert.equal(out.sync_status, 'needs_review');
    assert.equal(out.rendered_printed_content, 'rendered printed content');
    assert.deepEqual(out.answer_key, { q1: { answer: '...', points: 1 } });
    assert.deepEqual(out.points_per_question, { q1: 1 });
    assert.equal(out.total_points, 1);
  }
});

test('normalizePedalionQuiz and normalizeSharedWorksheet share assignment + quiz + test + worksheet contract', () => {
  const quiz = normalizePedalionQuiz({
    id: 'quiz-1',
    title: 'Quiz',
    subject: 'English',
    grade_level: 'Grade 4',
    questions: [],
  }, { worksheet_id: '100043', kind: 'quiz' });
  assert.equal(quiz.worksheet_id, '100043');
  assert.equal(quiz.kind, 'quiz');
  assert.equal(quiz.assessment_type, 'quiz');
  assert.equal(quiz.source_app, 'pedalion');

  const shared = normalizeSharedWorksheet({ worksheet_id: '100044', title: 'Shared' });
  assert.equal(shared.worksheet_id, '100044');
  assert.equal(shared.source_app, 'pedalion');
});

test('no invented totals + no invalid points + no numeric-string points', () => {
  assert.throws(() => normalizePedalionAssignment({ id: 'x', questions: [verifiedQuestion] }, { worksheet_id: '100042', total_points: 999 }), /total_points/i);
  assert.throws(() => verifyPrintedMultipleChoice(verifiedQuestion, verifiedKey, '1', rendered), /points/i);
  assert.throws(() => verifyPrintedMultipleChoice(verifiedQuestion, verifiedKey, Number.NaN, rendered), /points/i);
});

test('safe ids + stable source ids + secrets rejection + no prototype pollution', () => {
  assert.equal(worksheetDocId('100042'), '100042');
  assert.equal(stableSourceRefId('pedalion', 'quiz', 'quiz 1'), 'pedalion-quiz-quiz-1');
  assert.throws(() => worksheetDocId('__proto__'), /worksheet_id/i);
  assert.throws(() => rejectSharedWorksheetSecrets({ nested: { api_key: 'x' } }), /secret/i);
  assert.throws(() => rejectSharedWorksheetSecrets(JSON.parse('{"__proto__":{"x":1}}')), /__proto__|secret/i);
  const out = normalizeSharedWorksheet(JSON.parse('{"worksheet_id":"100042","constructor":{"x":1}}'));
  assert.equal(Object.prototype.hasOwnProperty.call(out, 'constructor'), false);
});
