import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLocalFirestore } from '../app/local-firestore.mjs';

async function tmp() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lf-'));
  return path.join(dir, 'db.json');
}

test('local firestore: set/get round-trip + persistence across reload', async () => {
  const file = await tmp();
  const db = await createLocalFirestore(file);
  await db.collection('classes').doc('c1').set({ class_id: 'c1', teacher_id: 't1', student_ids: ['s1'] });

  const snap = await db.collection('classes').doc('c1').get();
  assert.equal(snap.exists, true);
  assert.deepEqual(snap.data(), { class_id: 'c1', teacher_id: 't1', student_ids: ['s1'] });

  const db2 = await createLocalFirestore(file);
  const snap2 = await db2.collection('classes').doc('c1').get();
  assert.equal(snap2.exists, true);
  assert.equal(snap2.data().teacher_id, 't1');
});

test('local firestore: missing doc + where filter + collection get', async () => {
  const file = await tmp();
  const db = await createLocalFirestore(file);
  await db.collection('grades').doc('g1').set({ student_id: 's1', teacher_id: 't1', score_percent: 85 });
  await db.collection('grades').doc('g2').set({ student_id: 's1', teacher_id: 't2', score_percent: 70 });

  const missing = await db.collection('grades').doc('nope').get();
  assert.equal(missing.exists, false);
  assert.equal(missing.data(), undefined);

  const byTeacher = await db.collection('grades').where('teacher_id', '==', 't1').get();
  assert.equal(byTeacher.docs.length, 1);
  assert.equal(byTeacher.docs[0].id, 'g1');

  const all = await db.collection('grades').get();
  assert.equal(all.docs.length, 2);
});

test('local firestore: clones in and out (no shared references)', async () => {
  const file = await tmp();
  const db = await createLocalFirestore(file);
  const input = { student_ids: ['s1'] };
  await db.collection('classes').doc('c1').set(input);
  input.student_ids.push('s2');
  const snap = await db.collection('classes').doc('c1').get();
  assert.deepEqual(snap.data().student_ids, ['s1']);
});
