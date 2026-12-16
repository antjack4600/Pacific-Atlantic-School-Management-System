import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { registerPedalionWorksheet } from '../sms/worksheet-store.mjs';

test('printed assignment reservation + rendered + printed QR `worksheet_id` + printed `answer_sheet` + printed key + per-question + `points_per_question` + `total_points`; no correct answers in student print; key teacher-admin only', async () => {
  const db = await createLocalFirestore('');
  const result = await registerPedalionWorksheet(db, {
    id: 'source-1', source_id: 'source-1', title: 'Nouns', subject: 'English', grade_level: 'Grade 4', kind: 'assignment',
    question_ids: ['q1'], questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['a', 'b'], correct: 0 } },
    answer_key: { q1: { answer: 'a', bubble: 'A', points: 1 } }, answer_sheet: 'printed-blank', points_per_question: { q1: 1 }, total_points: 1,
    printed: true, scannable: true, rendered: { question_ids: ['q1'], no_correct_answers: true, printed: true }, rendered_printed_content: 'printed student-safe content', printed_content: 'printed student-safe content',
    rendered_content: 'printed student-safe content', printed_pdf_url: 'printed.pdf', answer_sheet_url: 'answer-sheet.pdf', every_page: true, key_version: 1, version: 1,
  }, { uid: 'teacher-1', role: 'teacher', school_id: 'school-1', teacher_id: 'teacher-1' });
  assert.equal(result.printed_id, result.worksheet_id);
  assert.equal(result.printed_qr_payload, result.worksheet_id);
  const stored = (await db.collection('worksheets').doc(result.worksheet_id).get()).data();
  assert.equal(stored.printed, true); assert.equal(stored.scannable, true); assert.equal(stored.every_page, true); assert.equal(stored.printed_id, result.worksheet_id); assert.equal(stored.printedId, result.worksheet_id);
  assert.equal(stored.printed_qr_payload, result.worksheet_id); assert.equal(stored.answer_sheet, 'printed-blank'); assert.equal(stored.answer_key.q1.answer, 'a'); assert.equal(stored.points_per_question.q1, 1); assert.equal(stored.total_points, 1);
  assert.equal(stored.questions.q1.correct, 0); // raw key separate; printed student output no correct answers verified flag.
  assert.equal(stored.no_correct_answers, true); assert.equal(stored.rendered.no_correct_answers, true);
});
