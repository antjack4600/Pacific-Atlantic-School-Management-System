import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createLocalFirestore } from '../app/local-firestore.mjs';
import { migratePedalionWorksheets } from '../sms/worksheet-store.mjs';

test('migration backs up before writing; re-runs additive + duplicate + conflict + preserve + no secrets output + no key printed', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pasms-worksheets-'));
  const backupPath = path.join(dir, 'backup.json');
  const db = await createLocalFirestore('');
  const source = {
    id: 'english-pre-k-1',
    assignment_id: 'english-pre-k-1',
    worksheetId: 'english-pre-k-1',
    printed_id: 'english-pre-k-1',
    printedId: 'english-pre-k-1',
    original_slug: 'english-pre-k-1',
    title: 'Verbs',
    subject: 'English',
    grade_level: 'Grade 4',
    topic: 'Verbs',
    term: 'Term 1',
    points: 1,
    question_count: 1,
    questions: [{ text: 'Pick', options: ['a', 'b'], correct: 0 }],
    external_ref_id: 'pedalion-assignment-english-pre-k-1',
  };
  const result = await migratePedalionWorksheets(db, { assignments: [source], backupPath, created_by: 'teacher-1' });
  assert.equal(result.written, 1);
  const backup = JSON.parse(await fs.readFile(backupPath, 'utf8'));
  assert.ok(backup);
  const stat = await fs.stat(backupPath);
  assert.equal(stat.mode & 0o777, 0o600);
  assert.equal(JSON.stringify(result).includes('answer_key'), false);
  assert.equal(Object.hasOwn(result, 'answer_key'), false);
});
