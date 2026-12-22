// Firestore-backed store for the enrollment server (same interface as the
// memory/file stores in school-enrollment-service.mjs). Needed when the API runs
// on a host without a persistent disk (Render/Koyeb free tiers).
//
// Design: the enrollment service interleaves reads and writes inside one
// "transaction", which a real Firestore transaction cannot do (reads must come
// before writes, max 500 writes). So transactions are emulated:
//   - in-process queue: one transaction at a time in this server instance,
//   - reads see the pending writes of the same transaction (overlay),
//   - writes are buffered and committed at the end in chunks (Firestore batch,
//     max 450 ops each),
//   - if a chunk fails, everything created in this run is deleted again
//     (compensation) so a failed enrollment does not leave a half school.
// A process crash between chunks can leave partial docs; every doc carries its
// school_id, so they can be identified and removed.
import { EnrollmentError } from './school-enrollment-service.mjs';

const clone = (v) => JSON.parse(JSON.stringify(v ?? {}));
const CHUNK = 450;

export function createFirestoreStore({ db } = {}) {
  if (!db || typeof db.collection !== 'function' || typeof db.batch !== 'function') {
    throw new Error('invalid-argument: a firebase-admin Firestore instance is required');
  }
  const coll = (name) => db.collection(String(name));
  let queue = Promise.resolve();

  return {
    runTransaction(fn) {
      const run = queue.then(async () => {
        const pending = []; // { type: 'set'|'update'|'delete', collection, id, data }
        const pendingMap = new Map(); // `${collection}/${id}` -> pending op
        const keyOf = (c, id) => `${c}/${id}`;

        const overlayGet = (collection, id) => {
          const op = pendingMap.get(keyOf(collection, id));
          if (op) return op.type === 'delete' ? null : { id, ...(op.data || {}) };
          return undefined;
        };
        const overlayList = (collection, rows) => {
          const out = new Map(rows.map((r) => [String(r.id), r]));
          for (const op of pending) {
            if (op.collection !== collection) continue;
            if (op.type === 'delete') out.delete(String(op.id));
            else out.set(String(op.id), { id: op.id, ...(op.data || {}) });
          }
          return [...out.values()];
        };

        const api = {
          async get(collection, id) {
            const over = overlayGet(collection, id);
            if (over !== undefined) return over;
            const snap = await coll(collection).doc(String(id)).get();
            return snap.exists ? { id: snap.id, ...(snap.data() || {}) } : null;
          },
          async list(collection) {
            const snap = await coll(collection).get();
            return overlayList(collection, snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) })));
          },
          async put(collection, id, data) {
            const existing = await api.get(collection, id);
            if (existing) throw new EnrollmentError('conflict', `${collection}/${id} already exists`);
            pending.push({ type: 'set', collection, id: String(id), data: clone(data) });
            pendingMap.set(keyOf(collection, id), pending[pending.length - 1]);
            return { id, ...clone(data) };
          },
          async update(collection, id, patch) {
            const existing = await api.get(collection, id);
            if (!existing) throw new EnrollmentError('not-found', `${collection}/${id} missing`);
            pending.push({ type: 'update', collection, id: String(id), data: clone(patch) });
            pendingMap.set(keyOf(collection, id), pending[pending.length - 1]);
            return { ...existing, ...clone(patch) };
          },
          async remove(collection, id) {
            const existing = await api.get(collection, id);
            if (!existing) throw new EnrollmentError('not-found', `${collection}/${id} missing`);
            pending.push({ type: 'delete', collection, id: String(id) });
            pendingMap.set(keyOf(collection, id), pending[pending.length - 1]);
          },
        };

        const out = await fn(api);
        if (!pending.length) return out;

        const committed = [];
        try {
          for (let i = 0; i < pending.length; i += CHUNK) {
            const slice = pending.slice(i, i + CHUNK);
            const batch = db.batch();
            for (const op of slice) {
              const ref = coll(op.collection).doc(op.id);
              if (op.type === 'set') batch.set(ref, op.data);
              else if (op.type === 'update') batch.update(ref, op.data);
              else batch.delete(ref);
            }
            await batch.commit();
            committed.push(...slice);
          }
        } catch (error) {
          // compensation: undo what this run created/changed (best effort)
          for (let i = 0; i < committed.length; i += CHUNK) {
            const slice = committed.slice(i, i + CHUNK);
            const batch = db.batch();
            for (const op of slice) {
              if (op.type === 'set') batch.delete(coll(op.collection).doc(op.id));
            }
            await batch.commit().catch(() => {});
          }
          throw error;
        }
        return out;
      });
      queue = run.then(() => {}, () => {});
      return run;
    },

    async getDoc(collection, id) {
      const snap = await coll(collection).doc(String(id)).get();
      return snap.exists ? { id: snap.id, ...(snap.data() || {}) } : null;
    },
    async list(collection) {
      const snap = await coll(collection).get();
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
    },
    async findUserByUsername(username) {
      const snap = await coll('users').where('username', '==', String(username)).limit(1).get();
      if (snap.empty) return null;
      const d = snap.docs[0];
      return { id: d.id, ...(d.data() || {}) };
    },
    async listUsers(role) {
      const snap = role ? await coll('users').where('role', '==', String(role)).get() : await coll('users').get();
      return snap.docs.map((d) => (d.data() || {}));
    },
  };
}
