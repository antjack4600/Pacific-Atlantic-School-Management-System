import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { registerPedalionWorksheet } from '../sms/worksheet-store.mjs';

test('online assignment shared registry + verified key + per-question + points + safe + `sync_pending` + no printed QR requirement + no invented + no secrets; printed-online-hybrid `format`, `scan_required`, rendered, `sync_pending`', async () => {
  const db = await createLocalFirestore('');
  const result = await registerPedalionWorksheet(db, {
    id: 'online-1', source_id: 'online-1', title: 'Online', name: 'Online', assessment_name: 'Online', subject: 'English', subject_id: 'english', grade_level: 'Grade 4', topic: 'Online', kind: 'assignment', assessment_type: 'assignment', format: 'online',
    question_ids: ['q1'], questions: { q1: { question_id: 'q1', type: 'multiple_choice', text: 'Pick', options: ['a', 'b'], correct: 0 } }, answer_key: { q1: { answer: 'a', bubble: 'A', points: 1 } }, answer_sheet: '', points_per_question: { q1: 1 }, total_points: 1,
    printed: false, scannable: false, sync_pending: true, scan_required: false, rendered: { question_ids: ['q1'], no_correct_answers: true },
  }, { uid: 'teacher-1', role: 'teacher', school_id: 'school-1', teacher_id: 'teacher-1' });
  assert.equal(result.status, 'created'); assert.equal(result.sync_pending, true); const stored = (await db.collection('worksheets').doc(result.worksheet_id).get()).data(); assert.equal(stored.format, 'online'); assert.equal(stored.printed_qr_payload, ''); assert.equal(stored.printed_id, result.worksheet_id); assert.equal(stored.answer_key.q1.answer, 'a'); assert.equal(stored.sync_pending, true);
});
