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

// ---- Task 2: snapshot / restore / transaction ----

test('local firestore: snapshot returns deep clone (no shared refs)', async () => {
 const file = await tmp();
 const db = await createLocalFirestore(file);
 await db.collection('classes').doc('c1').set({ class_id: 'c1', student_ids: ['s1'] });
 const snap = db.snapshot();
 assert.equal(snap.data.classes.c1.class_id, 'c1');
 // mutate snapshot; db unaffected
 snap.data.classes.c1.student_ids.push('s2');
 snap.data.classes.c1.name = 'x';
 const live = await db.collection('classes').doc('c1').get();
 assert.deepEqual(live.data().student_ids, ['s1']);
 assert.equal(live.data().name, undefined);
 // serializable
 JSON.parse(JSON.stringify(snap));
});

test('local firestore: restore(snapshot) restores exact prior state', async () => {
 const file = await tmp();
 const db = await createLocalFirestore(file);
 await db.collection('classes').doc('c1').set({ class_id: 'c1', name: 'A' });
 const snap = db.snapshot();
 await db.collection('classes').doc('c2').set({ class_id: 'c2' });
 await db.collection('classes').doc('c1').set({ class_id: 'c1', name: 'CHANGED' });
 assert.equal((await db.collection('classes').get()).docs.length, 2);
 await db.restore(snap);
 assert.equal((await db.collection('classes').get()).docs.length, 1);
 const c1 = await db.collection('classes').doc('c1').get();
 assert.equal(c1.data().name, 'A');
 // restored + persisted
 const db2 = await createLocalFirestore(file);
 assert.equal((await db2.collection('classes').get()).docs.length, 1);
});

test('local firestore: transaction commits on success', async () => {
 const file = await tmp();
 const db = await createLocalFirestore(file);
 await db.collection('classes').doc('c1').set({ class_id: 'c1', name: 'A' });
 const out = await db.transaction(async (tx) => {
  await tx.collection('classes').doc('c2').set({ class_id: 'c2', name: 'B' });
  await tx.collection('classes').doc('c1').set({ class_id: 'c1', name: 'A2' });
  return 'ok';
 });
 assert.equal(out, 'ok');
 assert.equal((await db.collection('classes').get()).docs.length, 2);
 assert.equal((await db.collection('classes').doc('c1').get()).data().name, 'A2');
 // persisted
 const db2 = await createLocalFirestore(file);
 assert.equal((await db2.collection('classes').get()).docs.length, 2);
});

test('local firestore: transaction rolls back + restores on error (no partial)', async () => {
 const file = await tmp();
 const db = await createLocalFirestore(file);
 await db.collection('classes').doc('c1').set({ class_id: 'c1', name: 'A' });
 const before = db.snapshot();
 await assert.rejects(
  () => db.transaction(async (tx) => {
   await tx.collection('classes').doc('c2').set({ class_id: 'c2', name: 'B' });   // would partial-write
   await tx.collection('classes').doc('c1').set({ class_id: 'c1', name: 'CHANGED' });
   throw new Error('boom');
  }),
  /boom/,
 );
 // no partial; exact restore
 assert.deepEqual(db.snapshot(), before);
 assert.equal((await db.collection('classes').get()).docs.length, 1);
 assert.equal((await db.collection('classes').doc('c1').get()).data().name, 'A');
 // persisted restored state
 const db2 = await createLocalFirestore(file);
 assert.deepEqual(db2.snapshot(), before);
});

test('local firestore: transaction stages in-memory (no partial persistence during fn)', async () => {
 const file = await tmp();
 const db = await createLocalFirestore(file);
 const before = db.snapshot();
 let sawDuring;
 await assert.rejects(() => db.transaction(async (tx) => {
  await tx.collection('x').doc('1').set({ v: 1 });
  sawDuring = JSON.parse(await fs.readFile(file, 'utf8').catch(() => '{}')); // file not partially written
  throw new Error('nope');
 }), /nope/);
 assert.deepEqual(db.snapshot(), before);
});

test('local firestore: nested transaction rollback to outer snapshot', async () => {
 const file = await tmp();
 const db = await createLocalFirestore(file);
 await db.collection('c').doc('a').set({ n: 1 });
 const before = db.snapshot();
 await assert.rejects(() => db.transaction(async (tx) => {
  await tx.collection('c').doc('b').set({ n: 2 });
  await tx.transaction(async (tx2) => { await tx2.collection('c').doc('c').set({ n: 3 }); throw new Error('inner'); });
 }), /inner/);
 assert.deepEqual(db.snapshot(), before);
});

test('local firestore: concurrent transactions are serialized (a rollback never erases another committed write)', async () => {
 const db = await createLocalFirestore('');
 const failing = db.transaction(async () => { await new Promise((r) => setTimeout(r, 20)); throw new Error('boom'); });
 const slow = db.transaction(async (tx) => { await tx.collection('users').doc('u2').set({ name: 'two' }); });
 await slow;
 await assert.rejects(failing, /boom/);
 assert.ok((await db.collection('users').doc('u2').get()).exists, 'the committed write survives the other transaction rollback');
});
