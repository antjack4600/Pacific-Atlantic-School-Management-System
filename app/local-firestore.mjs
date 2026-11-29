// Local-first Firestore-compatible adapter backed by a JSON file.
// Implements the minimal surface sms-store needs:
//   db.collection(name).doc(id).get() -> { exists, data() }
//   db.collection(name).doc(id).set(data)
//   db.collection(name).where(field, '==', value).get() -> { docs: [{ id, data() }] }
//   db.collection(name).get() -> { docs }
// No network. No secrets. Project file lives in app userData.
import { promises as fs } from 'node:fs';
import path from 'node:path';

function clone(v) { return v === undefined ? undefined : structuredClone(v); }

export class LocalFirestore {
  constructor(file) {
    this.file = file;
    this.data = {}; // { [collection]: { [id]: object } }
    this.seq = 0;
  }

  async load() {
    try {
      const raw = await fs.readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      this.data = parsed && typeof parsed === 'object' ? parsed : {};
      if (typeof this.data.__seq === 'number') this.seq = this.data.__seq;
    } catch {
      this.data = {};
    }
    return this;
  }

  async persist() {
    if (!this.file) return;
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const out = { ...this.data, __seq: this.seq };
    await fs.writeFile(this.file, JSON.stringify(out, null, 2), 'utf8');
  }

  collection(name) {
    if (!this.data[name]) this.data[name] = {};
    const bucket = this.data[name];
    const self = this;

    function makeDocRef(id) {
      const docId = id ?? `auto-${++self.seq}`;
      return {
        id: docId,
        async get() {
          const d = bucket[docId];
          return { id: docId, exists: d !== undefined, data: () => clone(d) };
        },
        async set(data) {
          bucket[docId] = clone(data);
          await self.persist();
        },
      };
    }

    function makeQuery(filters) {
      return {
        where(field, op, value) {
          if (op !== '==') throw new Error(`unsupported op ${op}`);
          return makeQuery([...filters, { field, value }]);
        },
        async get() {
          const docs = Object.entries(bucket)
            .filter(([, d]) => filters.every((f) => d?.[f.field] === f.value))
            .map(([id, d]) => ({ id, exists: true, data: () => clone(d) }));
          return { docs, size: docs.length, empty: docs.length === 0 };
        },
      };
    }

    const q = makeQuery([]);
    return { doc: (id) => makeDocRef(id), where: q.where, get: q.get };
  }
}

export async function createLocalFirestore(file) {
  const db = new LocalFirestore(file);
  await db.load();
  return db;
}
