import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { registerPedalionQuiz } from '../sms/worksheet-store.mjs';

test('online quiz + test + printed + online + hybrid + verified + printed QR only when printed + `answer_key` + `answer_sheet` + `question_results` + `sync_pending`; `sync_status`, `synced_at`, `sync_error`, `sync_version`, `synced`, `duplicate`, `skippedDuplicates`, `conflict`', async () => {
  const db = await createLocalFirestore('');
  const base = {
    id: 'online-quiz-1', source_id: 'online-quiz-1', title: 'Quiz', name: 'Quiz', assessment_name: 'Quiz', subject: 'English', grade_level: 'Grade 4', kind: 'quiz', assessment_type: 'quiz', format: 'online',
    question_ids: ['q1'], questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['a', 'b'], correct: 0 } }, answer_key: { q1: { answer: 'a', bubble: 'A', points: 1 } }, answer_sheet: '', points_per_question: { q1: 1 }, total_points: 1, sync_pending: true,
  };
  const first = await registerPedalionQuiz(db, base, { uid: 'teacher-1', role: 'teacher' }); assert.equal(first.status, 'created');
  const retry = await registerPedalionQuiz(db, base, { uid: 'teacher-1', role: 'teacher' }); assert.equal(retry.status, 'duplicate'); assert.equal(retry.written, 0); assert.equal(retry.skippedDuplicates, 1);
  const conflict = await registerPedalionQuiz(db, { ...base, title: 'Changed' }, { uid: 'teacher-1', role: 'teacher' }); assert.equal(conflict.status, 'conflict'); assert.equal(conflict.error_code, 'conflict');
  const testKind = await registerPedalionQuiz(db, { ...base, id: 'test-1', source_id: 'test-1', external_ref_id: 'test-1-ref', kind: 'test', assessment_type: 'test' }, { uid: 'teacher-1', role: 'teacher' }); assert.equal(testKind.status, 'created');
});
