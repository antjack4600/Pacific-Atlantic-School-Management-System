// Local-first Firestore-compatible adapter backed by a JSON file.
// Implements the minimal surface sms-store needs:
// db.collection(name).doc(id).get() -> { exists, data() }
// db.collection(name).doc(id).set(data)
// db.collection(name).where(field, '==', value).get() -> { docs: [{ id, data() }] }
// db.collection(name).get() -> { docs }
// Task 2 additive: snapshot() -> serializable clone; restore(snapshot);
// transaction(fn) -> staged in-memory + restore-on-error, persist once on success.
// No network. No secrets. Project file lives in app userData.
import { promises as fs } from 'node:fs'
import path from 'node:path'
function clone(v) { return v === undefined ? undefined : structuredClone(v); }

const SEQ_KEY = '__seq';

export class LocalFirestore {
 constructor(file) {
 this.file = file
 this.data = {}; // { [collection]: { [id]: object } }
 this.seq = 0
 // staged-transaction depth; while >0, writes are in-memory only (no persist)
 this._txDepth = 0
 this._queue = Promise.resolve() // transactions run one at a time
 }

 async load() {
 try {
 const raw = await fs.readFile(this.file, 'utf8')
 const parsed = JSON.parse(raw)
 this.data = parsed && typeof parsed === 'object' ? parsed : {}
 if (typeof this.data[SEQ_KEY] === 'number') this.seq = this.data[SEQ_KEY]
 delete this.data[SEQ_KEY]
 } catch {
 this.data = {}
 }
 return this
 }

 async persist() {
 if (this._txDepth > 0) return // staged inside transaction; commit persists
 if (!this.file) return
 await fs.mkdir(path.dirname(this.file), { recursive: true })
 const out = { ...clone(this.data), [SEQ_KEY]: this.seq }
 await fs.writeFile(this.file, JSON.stringify(out, null, 2), { encoding: 'utf8', mode: 0o600 })
 await fs.chmod(this.file, 0o600) // the store holds password hashes: owner-only, also for an existing file
 }

 // --- Task 2: snapshot / restore / transaction ---

 /** Serializable deep clone of full db state. No shared refs; no secrets added. */
 snapshot() {
 return { data: clone(this.data) || {}, seq: this.seq }
 }

 /** Restore from a snapshot() value; persists restored state (unless staged in a transaction). */
 async restore(snapshot) {
 const snap = snapshot || { data: {}, seq: 0 }
 this.data = clone(snap.data) || {}
 this.seq = typeof snap.seq === 'number' ? snap.seq : 0
 delete this.data[SEQ_KEY]
 await this.persist()
 return this
 }

 /**
 * Run fn inside an atomic transaction. Staged in-memory; on success persist once;
 * on ANY error restore exact prior state (and persist restored). No partial writes.
 * Nested transactions: inner rolls back to inner snapshot; outer restore still applies.
 * Concurrent transactions are SERIALIZED: one never sees or undoes another's commit.
 */
 transaction(fn) {
 if (this._txDepth > 0) return this._runTransaction(fn); // nested: part of the outer transaction
 const run = this._queue.then(() => this._runTransaction(fn));
 this._queue = run.catch(() => {}); // a failed transaction must not wedge the queue
 return run;
 }

 async _runTransaction(fn) {
 const before = this.snapshot()
 const outerDepth = this._txDepth
 this._txDepth = outerDepth + 1
 let result
 try {
  result = await fn(this)
 } catch (e) {
  this._txDepth = outerDepth
  await this.restore(before)
  throw e
 }
 this._txDepth = outerDepth
 if (this._txDepth === 0) {
  // commit: restore-on-error safety + single persist
  try {
   await this.persist()
  } catch (e) {
   await this.restore(before)
   throw e
  }
 }
 return result
 }

 collection(name) {
 // read paths never mutate state; `set` creates the bucket on demand.
 const self = this
 function bucket() { return self.data[name] || {} }
 function makeDocRef(id) {
 const docId = id ?? `auto-${++self.seq}`
 return {
 id: docId,
 async get() {
 const d = bucket()[docId]
 return { id: docId, exists: d !== undefined, data: () => clone(d) }
 },
 async set(data) {
 if (!self.data[name]) self.data[name] = {}
 self.data[name][docId] = clone(data)
 await self.persist()
 },
 async create(data) {
 if (bucket()[docId] !== undefined) throw new Error(`already exists: ${name}/${docId}`)
 if (!self.data[name]) self.data[name] = {}
 self.data[name][docId] = clone(data)
 await self.persist()
 },
 }
 }

 function makeQuery(filters) {
 return {
 where(field, op, value) {
 if (op !== '==') throw new Error(`unsupported op ${op}`)
 return makeQuery([...filters, { field, value }])
 },
 async get() {
 const docs = Object.entries(bucket())
 .filter(([, d]) => filters.every((f) => d?.[f.field] === f.value))
 .map(([id, d]) => ({ id, exists: true, data: () => clone(d) }))
 return { docs, size: docs.length, empty: docs.length === 0 }
 },
 }
 }

 const q = makeQuery([])
 return { doc: (id) => makeDocRef(id), where: q.where, get: q.get }
 }
}

export async function createLocalFirestore(file) {
 const db = new LocalFirestore(file)
 await db.load()
 return db
}
