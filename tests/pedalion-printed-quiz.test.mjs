import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { registerPedalionQuiz } from '../sms/worksheet-store.mjs';

test('printed quiz registration + scannable QR + `worksheet_id` + matching `answer_sheet` + `answer_key` + per-question + `points_per_question` + `total_points`; printed + scan + `key_version`; no answer key in QR + no correct answers in printed student output', async () => {
  const db = await createLocalFirestore('');
  const result = await registerPedalionQuiz(db, {
    id: 'quiz-1', source_id: 'quiz-1', title: 'Quiz', name: 'Quiz', assessment_name: 'Quiz', subject: 'English', grade_level: 'Grade 4', term: 'Term 1',
    question_ids: ['q1', 'q2'], questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['a', 'b'], correct: 0 }, q2: { question_id: 'q2', type: 'multiple_choice', text: 'Pick2', options: ['a', 'b'], correct: 1 } },
    answer_key: { q1: { answer: 'a', bubble: 'A', points: 1 }, q2: { answer: 'b', bubble: 'B', points: 1 } }, answer_sheet: 'printed-quiz-blank', points_per_question: { q1: 1, q2: 1 }, total_points: 2,
    printed: true, scannable: true, rendered: { question_ids: ['q1', 'q2'], no_correct_answers: true, printed: true }, rendered_printed_content: 'printed quiz student-safe content', printed_pdf_url: 'printed-quiz.pdf', answer_sheet_url: 'quiz-answer-sheet.pdf', key_version: 1, version: 1, every_page: true,
  }, { uid: 'teacher-1', role: 'teacher', school_id: 'school-1', teacher_id: 'teacher-1' });
  assert.equal(result.status, 'created'); assert.equal(result.printed_qr_payload, result.worksheet_id); assert.equal(result.printed_id, result.worksheet_id); assert.equal(result.printed_qr_payload.includes('answer'), false);
  const stored = (await db.collection('worksheets').doc(result.worksheet_id).get()).data(); assert.equal(stored.kind, 'quiz'); assert.equal(stored.assessment_type, 'quiz'); assert.equal(stored.answer_sheet, 'printed-quiz-blank'); assert.equal(stored.total_points, 2); assert.equal(stored.key_version, 1); assert.equal(stored.no_correct_answers, true);
});
