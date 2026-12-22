// Firestore-backed enrollment store (runs against the emulator; skipped without it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createFirestoreStore } from '../app/firestore-store.mjs';

const EMULATOR = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

test('firestore store: transaction put/get/list/update/remove + unique put', { skip: !EMULATOR }, async () => {
  const app = getApps().find((a) => a.name === 'store-test') || initializeApp({ projectId: 'pacific-atlantic-sms' }, 'store-test');
  const db = getFirestore(app);
  const store = createFirestoreStore({ db });
  const id = `doc-${Date.now()}`;
  const result = await store.runTransaction(async (tx) => {
    await tx.put('store_test', id, { a: 1 });
    const got = await tx.get('store_test', id);
    await tx.update('store_test', id, { b: 2 });
    await tx.put('store_test', `${id}-2`, { a: 3 });
    return { got, listed: (await tx.list('store_test')).map((r) => r.id) };
  });
  assert.equal(result.got.a, 1);
  assert.ok(result.listed.includes(id));

  await assert.rejects(
    store.runTransaction(async (tx) => { await tx.put('store_test', id, { a: 9 }); }),
    /already exists/);

  const doc = await store.getDoc('store_test', id);
  assert.deepEqual({ a: doc.a, b: doc.b }, { a: 1, b: 2 });

  await store.runTransaction(async (tx) => { await tx.remove('store_test', `${id}-2`); });
  assert.equal(await store.getDoc('store_test', `${id}-2`), null);
});

test('firestore store requires a Firestore instance', () => {
  assert.throws(() => createFirestoreStore({}), /Firestore instance is required/);
});
