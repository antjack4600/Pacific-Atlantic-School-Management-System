import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { isValidWorksheetId, importPedalionWorksheets, recordQuestionResults, listQuestionResults } from '../sms/worksheet-store.mjs';

test('worksheet_id must be a 6-digit numeric string', () => {
  assert.equal(isValidWorksheetId('100001'), true);
  assert.equal(isValidWorksheetId('10001'), false);
  assert.equal(isValidWorksheetId('A00001'), false);
});

test('importPedalionWorksheets seeds 100001+ and is idempotent (no overwrite)', async () => {
  const db = await createLocalFirestore('');
  const assignments = { items: [
    { assignment_number: 1, grade: 'Grade 1', topic: 'Action Verbs', questions: { q1:{type:'multiple_choice', text:'Pick', options:['run','blue']}, q2:{type:'short_answer', text:'Verb?'}, q3:{type:'matching', text:'Match'}, q4:{type:'ordering', text:'Order'}, q5:{type:'fill_in_blank', text:'___'} } },
  ] };
  const answerKeys = { items: [{ worksheet: 'Grade_1_Action_Verbs_Worksheet.docx', answers: { q1:'A', q2:'run', q3:'1-b,2-a', q4:'1,2,3', q5:'run' } }] };
  const r1 = await importPedalionWorksheets(db, { assignments, answerKeys, now: () => '2026-12-05T00:00:00Z', created_by: 'admin' });
  assert.equal(r1.imported, 1);
  assert.equal(r1.worksheets[0].worksheet_id, '100001');
  assert.equal(r1.worksheets[0].answer_key.q1.answer, 'A');
  const r2 = await importPedalionWorksheets(db, { assignments, answerKeys, now: () => '2026-12-05T00:00:00Z', created_by: 'admin' });
  assert.equal(r2.imported, 0);
  assert.equal(r2.skipped, 1);
});

test('recordQuestionResults validates and stores per-question rows', async () => {
  const db = await createLocalFirestore('');
  await importPedalionWorksheets(db, {
    assignments: { items: [{ assignment_number: 1, grade: 'Grade 1', topic: 'T', questions: { q1:{type:'multiple_choice', text:'t', options:['a','b']}, q2:{type:'short_answer',text:'t'}, q3:{type:'matching',text:'t'}, q4:{type:'ordering',text:'t'}, q5:{type:'fill_in_blank',text:'t'} } }] },
    answerKeys: { items: [{ worksheet: 'Grade_1_T_Worksheet.docx', answers: { q1:'A',q2:'x',q3:'1-a',q4:'1,2',q5:'x' } }] },
    now: () => '2026-12-05T00:00:00Z', created_by: 'admin',
  });
  const res = await recordQuestionResults(db, [
    { worksheet_id: '100001', student_id: 's1', question_id: 'q1', correct: false, points_awarded: 0, points_possible: 20, subject_id: 'english', term: 'T1' },
    { worksheet_id: '100001', student_id: 's1', question_id: 'q2', correct: true, points_awarded: 20, points_possible: 20, subject_id: 'english', term: 'T1' },
  ], { now: () => '2026-12-05T01:00:00Z', graded_by: 't1' });
  assert.equal(res.written, 2);
  const rows = await listQuestionResults(db, { worksheet_id: '100001' });
  assert.equal(rows.length, 2);
  assert.equal(rows.find(r => r.question_id === 'q1').correct, false);
});
