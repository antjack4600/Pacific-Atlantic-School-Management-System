// Shared referential integrity + safe ids. No new dep; no secrets; no silent unknown.
//
// `checkReferences(db, type, record, opts) -> Promise<{ok, errors}>`
// `checkReferencesSync(opts-references...)`, `checkNoDuplicateUid`, `createIfAbsent`.
// `safeDocId` sanitizes raw ids: no empty, no `/`, no `\`, no `..`, no `.`, no `__proto__`.
// `teacher_id` (school/staff id) and `uid` (auth id) are distinct; `uid!==teacher_id` is allowed.
// No `__proto__`; no silent unknown; no silent merge. `class_id` grade shape untouched.

export const PARTY_TYPES = Object.freeze([
  'student', 'staff', 'teacher', 'parent', 'vendor', 'school', 'organization', 'class', 'other', 'none', '',
]);

export const STUDENT_REF_TYPES = new Set(['attendance', 'grades', 'parents', 'parent', 'messages', 'message', 'finance', 'student', 'classes']);
export const STAFF_REF_TYPES = new Set(['teacher', 'staff', 'teachers', 'staff_attendance', 'payroll', 'finance', 'expenses', 'expense', 'attendance']);

const TEACHER_COLLECTION = 'teachers';
const STUDENT_COLLECTION = 'students';
const CLASS_COLLECTION = 'classes';
const VENDOR_COLLECTION = 'vendors';
const STAFF_ATTENDANCE_COLLECTION = 'staff_attendance';
const ORGANIZATION_COLLECTION = 'organizations';

const TEACHER_ID_KEYS = ['teacher_id', 'staff_id', 'uid', 'id'];
const STUDENT_ID_KEYS = ['student_id', 'id'];
const VENDOR_ID_KEYS = ['vendor_id', 'id'];
const STAFF_ATTENDANCE_ID_KEYS = ['attendance_id', 'id'];
const CLASS_ID_KEYS = ['class_id', 'id'];
const ORG_ID_KEYS = ['school_id', 'organization_id', 'id'];

function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined; }
function isScalar(v) { return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'; }

/** URL/CSV/XLSX-safe slug id. Lowercase; invalid runs -> '-'; accents stripped. Empty -> ''. */
export function slugId(value) {
  return String(value ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * Safe doc id. No empty, no `/`, no `\`, no `..`, no `.`, no `__proto__`.
 * Raw ids are sanitized; `a/b`/`..`/`__proto__` cannot escape; no silent unknown afterwards.
 */
export function safeDocId(id) {
  const s = slugId(id);
  const safe = (s.length > 0 && s !== '.' && s !== '..' && !s.includes('/') && !s.includes('\\') && s !== '__proto__')
    ? s
    : `id-${s || 'unnamed'}`;
  // final belt-and-suspenders
  const out = safe === '__proto__' ? 'proto' : safe;
  return out === '__proto__' ? 'proto' : out;
}

export const safeId = safeDocId;

export function safeCollectionName(name) {
  const s = String(name ?? '').trim();
  // collection names are server-owned; no `__proto__`, no `/`, no `\`, no `..`, no `.`; preserve underscores.
  const safe = s.replace(/[\/\\]+/g, '-').replace(/^\.+|\.+$/g, '').replace(/\.\./g, '').replace(/\s+/g, '-');
  const out = (safe.length > 0 && safe !== '__proto__' && safe !== '.' && safe !== '..') ? safe : `collection-${safeDocId(safe) || 'unnamed'}`;
  return out === '__proto__' ? 'proto' : out;
}

/** Drop `__proto__` keys; flat copy; no prototype pollution. */
function safeDoc(doc) {
  const out = {};
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return out;
  for (const [k, v] of Object.entries(doc)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    // own scalar/object already; no setter
    Object.defineProperty(out, k, { value: v, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

function idSetFrom(list, kind) {
  const ids = new Set();
  if (!list) return ids;
  const add = (id) => { if (id != null && String(id).trim() !== '') ids.add(String(id).trim()); };
  if (list instanceof Set) { for (const v of list) add(v); return ids; }
  if (Array.isArray(list)) { for (const v of list) add(v); return ids; }
  if (typeof list === 'object') {
    for (const v of Object.values(list)) add(v);
  }
  return ids;
}

function knownSet(opts, kind) {
  const known = opts.references || opts.known || opts.knownRefs || {};
  const sets = new Set();
  for (const key of [kind, `${kind}s`, kind === 'teacher' ? 'staff' : kind, kind === 'staff' ? 'teacher' : kind]) {
    const v = own(known, key);
    if (v) for (const id of idSetFrom(v, kind)) sets.add(id);
  }
  // also allow a flat `known` set for the kind
  return sets;
}

function batchRecords(opts) {
  const batch = [...(Array.isArray(opts.batch) ? opts.batch : []), ...(Array.isArray(opts.batchValid) ? opts.batchValid : [])];
  return batch.filter((r) => r && typeof r === 'object' && !Array.isArray(r));
}

function idsFromDoc(doc, keys, kind) {
  const out = new Set();
  if (!doc || typeof doc !== 'object') return out;
  const add = (v) => { if (v != null && String(v).trim() !== '') out.add(String(v).trim()); };
  add(doc.id);
  for (const k of keys) add(own(doc, k));
  // safe slug variants
  for (const k of keys) { const v = own(doc, k); if (v != null && String(v).trim() !== '') out.add(safeDocId(v)); }
  if (doc.id != null) out.add(safeDocId(doc.id));
  // teacher uid mapping is a valid teacher reference for trusted grading
  if (kind === 'teacher' || kind === 'staff') add(own(doc, 'uid'));
  return out;
}

function batchMatches(batch, collection, id, keys, kind) {
  const needle = String(id ?? '').trim();
  const safeNeedle = safeDocId(needle);
  for (const rec of batch) {
    // batch records for this collection
    const recCollection = own(rec, '_collection') || own(rec, 'collection');
    if (recCollection && String(recCollection) !== collection) continue;
    const ids = idsFromDoc(rec, keys, kind);
    if (ids.has(needle) || ids.has(safeNeedle)) return true;
  }
  return false;
}

async function collectionDocs(db, collection, cache) {
  const name = safeCollectionName(collection);
  if (cache.has(name)) return cache.get(name);
  let docs = [];
  try {
    if (db && typeof db.collection === 'function') {
      const snap = await db.collection(name).get();
      docs = (snap && Array.isArray(snap.docs) ? snap.docs : []).map((d) => ({ id: d.id, ...((d.data ? d.data() : d) || {}) }));
    }
  } catch { docs = []; }
  cache.set(name, docs);
  return docs;
}

async function hasRef(db, collection, id, keys, kind, opts, cache) {
  if (id == null || String(id).trim() === '') return false;
  const needle = String(id).trim();
  const safeNeedle = safeDocId(needle);
  if (needle === '__proto__' || safeNeedle === '__proto__') return false;
  // known references
  if (knownSet(opts, kind).has(needle) || knownSet(opts, kind).has(safeNeedle)) return true;
  // batch-local creations satisfy references
  if (batchMatches(batchRecords(opts), collection, needle, keys, kind)) return true;
  // db direct doc
  try {
    if (db && typeof db.collection === 'function') {
      const name = safeCollectionName(collection);
      const ref = db.collection(name).doc(safeNeedle);
      if (ref && typeof ref.get === 'function') {
        const snap = await ref.get();
        if (snap && snap.exists) return true;
      }
    }
  } catch { /* fall through to collection scan */ }
  const docs = await collectionDocs(db, collection, cache);
  for (const d of docs) {
    const ids = idsFromDoc(d, keys, kind);
    if (ids.has(needle) || ids.has(safeNeedle)) return true;
  }
  return false;
}

function addError(errors, field, message) { errors.push({ field, message }); }

function normalizeType(type) {
  const t = String(type ?? '').trim().toLowerCase();
  if (t === 'staff') return 'teachers';
  if (t === 'teacher') return 'teachers';
  if (t === 'organization') return 'organizations';
  if (t === 'expense') return 'expenses';
  if (t === 'vendor') return 'vendors';
  if (t === 'class') return 'classes';
  if (t === 'student') return 'students';
  if (t === 'parent') return 'parents';
  if (t === 'message') return 'messages';
  if (t === 'grade') return 'grades';
  return t;
}

/**
 * Verify referential integrity. No silent unknown.
 * @returns {Promise<{ok:boolean, errors:Array<{field:string,message:string}>}>}
 */
export async function checkReferences(db, type, record = {}, opts = {}) {
  const errors = [];
  const t = normalizeType(type);
  const rec = (record && typeof record === 'object' && !Array.isArray(record)) ? record : {};
  const cache = new Map();
  const o = opts || {};

  // no `__proto__` ids anywhere
  for (const field of ['class_id','student_id','teacher_id','staff_id','school_id','vendor_id','party_id','record_id','expense_id','attendance_id','payroll_id','audit_id','message_id','parent_id','grade_id','organization_id']) {
    const v = own(rec, field);
    if (v != null && String(v).trim() !== '' && (String(v).trim() === '__proto__' || safeDocId(v) === '__proto__')) addError(errors, field, 'unsafe id `__proto__` rejected');
  }

  // classes.teacher_id -> teacher; class.teacher_id can match teacher_id OR uid mapping; no `unassigned`.
  if (t === 'classes' || t === 'class') {
    const teacher_id = own(rec, 'teacher_id');
    if (teacher_id == null || String(teacher_id).trim() === '') addError(errors, 'teacher_id', 'class.teacher_id required');
    else if (!(await hasRef(db, TEACHER_COLLECTION, teacher_id, TEACHER_ID_KEYS, 'teacher', o, cache))) addError(errors, 'teacher_id', `unknown teacher reference: ${String(teacher_id).trim()}`);
    // roster -> student; no silent unknown
    const roster = own(rec, 'student_ids');
    if (roster != null) {
      if (!Array.isArray(roster)) addError(errors, 'student_ids', 'roster must be a list of student ids');
      else for (const sid of roster) {
        if (sid == null || String(sid).trim() === '') { addError(errors, 'student_ids', 'empty student in roster'); continue; }
        if (!(await hasRef(db, STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student', o, cache))) addError(errors, 'student_ids', `unknown roster student reference: ${String(sid).trim()}`);
      }
    }
  }

  // attendance.student_id -> student; attendance.class_id -> class; attendance.teacher_id -> teacher
  if (t === 'attendance') {
    const sid = own(rec, 'student_id');
    if (sid != null && String(sid).trim() !== '' && !(await hasRef(db, STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student', o, cache))) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`);
    const cid = own(rec, 'class_id');
    if (cid != null && String(cid).trim() !== '' && !(await hasRef(db, CLASS_COLLECTION, cid, CLASS_ID_KEYS, 'class', o, cache))) addError(errors, 'class_id', `unknown class reference: ${String(cid).trim()}`);
    const tid = own(rec, 'teacher_id');
    if (tid != null && String(tid).trim() !== '' && !(await hasRef(db, TEACHER_COLLECTION, tid, TEACHER_ID_KEYS, 'teacher', o, cache))) addError(errors, 'teacher_id', `unknown teacher reference: ${String(tid).trim()}`);
  }

  // grades.student_id -> student; grades.teacher_id -> teacher (optional); NO class_id grade shape; no grading change
  if (t === 'grades') {
    const sid = own(rec, 'student_id');
    if (sid != null && String(sid).trim() !== '' && !(await hasRef(db, STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student', o, cache))) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`);
    const tid = own(rec, 'teacher_id');
    if (tid != null && String(tid).trim() !== '' && !(await hasRef(db, TEACHER_COLLECTION, tid, TEACHER_ID_KEYS, 'teacher', o, cache))) addError(errors, 'teacher_id', `unknown teacher reference: ${String(tid).trim()}`);
  }

  // staff_attendance.staff_id -> staff
  if (t === 'staff_attendance') {
    const sid = own(rec, 'staff_id') ?? own(rec, 'teacher_id');
    if (sid == null || String(sid).trim() === '') addError(errors, 'staff_id', 'staff_id required');
    else if (!(await hasRef(db, TEACHER_COLLECTION, sid, TEACHER_ID_KEYS, 'teacher', o, cache))) addError(errors, 'staff_id', `unknown staff reference: ${String(sid).trim()}`);
  }

  // payroll.staff_id -> staff; linked_attendance_ids -> staff_attendance
  if (t === 'payroll') {
    const sid = own(rec, 'staff_id');
    if (sid == null || String(sid).trim() === '') addError(errors, 'staff_id', 'staff_id required');
    else if (!(await hasRef(db, TEACHER_COLLECTION, sid, TEACHER_ID_KEYS, 'teacher', o, cache))) addError(errors, 'staff_id', `unknown staff reference: ${String(sid).trim()}`);
    const linked = own(rec, 'linked_attendance_ids');
    if (linked != null) {
      const list = Array.isArray(linked) ? linked : [linked];
      for (const lid of list) {
        if (lid == null || String(lid).trim() === '') continue;
        if (!(await hasRef(db, STAFF_ATTENDANCE_COLLECTION, lid, STAFF_ATTENDANCE_ID_KEYS, 'staff_attendance', o, cache))) addError(errors, 'linked_attendance_ids', `unknown staff_attendance reference: ${String(lid).trim()}`);
      }
    }
    // payroll period closed check is applied by caller; here just referential
  }

  // finance / expense references
  if (t === 'finance' || t === 'expenses' || t === 'expense') {
    const sid = own(rec, 'student_id');
    if (sid != null && String(sid).trim() !== '' && !(await hasRef(db, STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student', o, cache))) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`);

    // party_type validation
    const party_type = own(rec, 'party_type');
    const pt = party_type == null ? '' : String(party_type).trim();
    if (pt !== '' && !PARTY_TYPES.includes(pt)) addError(errors, 'party_type', `unknown party_type: ${pt}`);
    const party_id = own(rec, 'party_id');
    if (party_id != null && String(party_id).trim() !== '') {
      const pid = String(party_id).trim();
      if (pt !== 'student' && pt !== 'staff' && pt !== 'teacher') {
        addError(errors, 'party_type', 'party_id requires party_type student or staff/teacher');
      }
      // finance.party_id -> student/staff
      const collection = pt === 'student' ? STUDENT_COLLECTION : TEACHER_COLLECTION;
      const keys = pt === 'student' ? STUDENT_ID_KEYS : TEACHER_ID_KEYS;
      const kind = pt === 'student' ? 'student' : 'teacher';
      if (!(await hasRef(db, collection, pid, keys, kind, o, cache))) addError(errors, 'party_id', `unknown party reference: ${pid}`);
    }

    const vid = own(rec, 'vendor_id');
    if (vid != null && String(vid).trim() !== '' && !(await hasRef(db, VENDOR_COLLECTION, vid, VENDOR_ID_KEYS, 'vendor', o, cache))) addError(errors, 'vendor_id', `unknown vendor reference: ${String(vid).trim()}`);

    const staff = own(rec, 'staff_id');
    if (staff != null && String(staff).trim() !== '' && !(await hasRef(db, TEACHER_COLLECTION, staff, TEACHER_ID_KEYS, 'teacher', o, cache))) addError(errors, 'staff_id', `unknown staff reference: ${String(staff).trim()}`);

    const linked = own(rec, 'linked_attendance_id');
    if (linked != null && String(linked).trim() !== '' && !(await hasRef(db, STAFF_ATTENDANCE_COLLECTION, linked, STAFF_ATTENDANCE_ID_KEYS, 'staff_attendance', o, cache))) addError(errors, 'linked_attendance_id', `unknown staff_attendance reference: ${String(linked).trim()}`);
  }

  // parents.student_id -> student
  if (t === 'parents') {
    const sid = own(rec, 'student_id');
    if (sid != null && String(sid).trim() !== '' && !(await hasRef(db, STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student', o, cache))) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`);
  }

  // messages.student_id -> student (optional)
  if (t === 'messages') {
    const sid = own(rec, 'student_id');
    if (sid != null && String(sid).trim() !== '' && !(await hasRef(db, STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student', o, cache))) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`);
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Synchronous variant for pure builders when references are pre-resolved in `opts.references`.
 * `opts.references` accepts flat Sets/arrays/objects keyed by kind (teachers/students/vendors/staff_attendance/...)
 * or full doc arrays; `opts.batch`/`opts.batchValid` satisfy batch-local references. No silent unknown.
 */
export function checkReferencesSync(type, record = {}, opts = {}) {
  const errors = [];
  const t = normalizeType(type);
  const rec = (record && typeof record === 'object' && !Array.isArray(record)) ? record : {};
  const known = opts.references || opts.known || {};
  const batch = batchRecords(opts);

  // collect known docs per collection from pre-resolved `references`
  const docsByCollection = new Map();
  const addDoc = (collection, doc) => {
    const name = safeCollectionName(collection);
    if (!docsByCollection.has(name)) docsByCollection.set(name, []);
    docsByCollection.get(name).push(doc);
  };
  for (const [key, value] of Object.entries(known)) {
    const collection = key === 'teacher' || key === 'teachers' || key === 'staff' ? TEACHER_COLLECTION
      : key === 'student' || key === 'students' ? STUDENT_COLLECTION
      : key === 'vendor' || key === 'vendors' ? VENDOR_COLLECTION
      : key === 'staff_attendance' || key === 'staffAttendance' ? STAFF_ATTENDANCE_COLLECTION
      : key === 'class' || key === 'classes' ? CLASS_COLLECTION
      : key === 'organization' || key === 'organizations' || key === 'school' || key === 'schools' ? ORGANIZATION_COLLECTION
      : safeCollectionName(key);
    const list = value instanceof Set ? [...value] : (Array.isArray(value) ? value : (value && typeof value === 'object' ? Object.values(value) : [value]));
    for (const x of list) {
      if (x == null) continue;
      if (typeof x === 'string' || typeof x === 'number') addDoc(collection, { id: String(x) });
      else addDoc(collection, { ...(x || {}) });
    }
  }
  for (const rec2 of batch) addDoc(rec2._collection || rec2.collection || '', rec2);

  function hasRefSync(collection, id, keys, kind) {
    if (id == null || String(id).trim() === '') return false;
    const needle = String(id).trim(); const safeNeedle = safeDocId(needle);
    if (needle === '__proto__' || safeNeedle === '__proto__') return false;
    if (knownSet(opts, kind).has(needle) || knownSet(opts, kind).has(safeNeedle)) return true;
    if (batchMatches(batch, collection, needle, keys, kind)) return true;
    const name = safeCollectionName(collection);
    const docs = docsByCollection.get(name) || [];
    for (const d of docs) { const ids = idsFromDoc(d, keys, kind); if (ids.has(needle) || ids.has(safeNeedle)) return true; }
    return false;
  }

  for (const field of ['class_id','student_id','teacher_id','staff_id','school_id','vendor_id','party_id','record_id','expense_id','attendance_id','payroll_id','audit_id','message_id','parent_id','grade_id','organization_id']) {
    const v = own(rec, field);
    if (v != null && String(v).trim() !== '' && (String(v).trim() === '__proto__' || safeDocId(v) === '__proto__')) addError(errors, field, 'unsafe id `__proto__` rejected');
  }

  if (t === 'classes') {
    const teacher_id = own(rec, 'teacher_id');
    if (teacher_id == null || String(teacher_id).trim() === '') addError(errors, 'teacher_id', 'class.teacher_id required');
    else if (!hasRefSync(TEACHER_COLLECTION, teacher_id, TEACHER_ID_KEYS, 'teacher')) addError(errors, 'teacher_id', `unknown teacher reference: ${String(teacher_id).trim()}`);
    const roster = own(rec, 'student_ids');
    if (roster != null) {
      if (!Array.isArray(roster)) addError(errors, 'student_ids', 'roster must be a list');
      else for (const sid of roster) if (sid == null || String(sid).trim() === '' || !hasRefSync(STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student')) addError(errors, 'student_ids', `unknown roster student reference: ${String(sid).trim()}`);
    }
  }
  if (t === 'attendance') {
    const sid = own(rec, 'student_id'); if (sid != null && String(sid).trim() !== '' && !hasRefSync(STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student')) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`);
    const cid = own(rec, 'class_id'); if (cid != null && String(cid).trim() !== '' && !hasRefSync(CLASS_COLLECTION, cid, CLASS_ID_KEYS, 'class')) addError(errors, 'class_id', `unknown class reference: ${String(cid).trim()}`);
    const tid = own(rec, 'teacher_id'); if (tid != null && String(tid).trim() !== '' && !hasRefSync(TEACHER_COLLECTION, tid, TEACHER_ID_KEYS, 'teacher')) addError(errors, 'teacher_id', `unknown teacher reference: ${String(tid).trim()}`);
  }
  if (t === 'grades') {
    const sid = own(rec, 'student_id'); if (sid != null && String(sid).trim() !== '' && !hasRefSync(STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student')) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`);
    const tid = own(rec, 'teacher_id'); if (tid != null && String(tid).trim() !== '' && !hasRefSync(TEACHER_COLLECTION, tid, TEACHER_ID_KEYS, 'teacher')) addError(errors, 'teacher_id', `unknown teacher reference: ${String(tid).trim()}`);
  }
  if (t === 'staff_attendance') {
    const sid = own(rec, 'staff_id') ?? own(rec, 'teacher_id');
    if (sid == null || String(sid).trim() === '') addError(errors, 'staff_id', 'staff_id required');
    else if (!hasRefSync(TEACHER_COLLECTION, sid, TEACHER_ID_KEYS, 'teacher')) addError(errors, 'staff_id', `unknown staff reference: ${String(sid).trim()}`);
  }
  if (t === 'payroll') {
    const sid = own(rec, 'staff_id');
    if (sid == null || String(sid).trim() === '') addError(errors, 'staff_id', 'staff_id required');
    else if (!hasRefSync(TEACHER_COLLECTION, sid, TEACHER_ID_KEYS, 'teacher')) addError(errors, 'staff_id', `unknown staff reference: ${String(sid).trim()}`);
    const linked = own(rec, 'linked_attendance_ids'); const list = linked == null ? [] : (Array.isArray(linked) ? linked : [linked]);
    for (const lid of list) if (lid != null && String(lid).trim() !== '' && !hasRefSync(STAFF_ATTENDANCE_COLLECTION, lid, STAFF_ATTENDANCE_ID_KEYS, 'staff_attendance')) addError(errors, 'linked_attendance_ids', `unknown staff_attendance reference: ${String(lid).trim()}`);
  }
  if (t === 'finance' || t === 'expenses' || t === 'expense') {
    const sid = own(rec, 'student_id'); if (sid != null && String(sid).trim() !== '' && !hasRefSync(STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student')) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`);
    const pt = own(rec, 'party_type') == null ? '' : String(own(rec, 'party_type')).trim();
    if (pt !== '' && !PARTY_TYPES.includes(pt)) addError(errors, 'party_type', `unknown party_type: ${pt}`);
    const party_id = own(rec, 'party_id');
    if (party_id != null && String(party_id).trim() !== '') {
      const pid = String(party_id).trim();
      if (pt !== 'student' && pt !== 'staff' && pt !== 'teacher') addError(errors, 'party_type', 'party_id requires party_type student or staff/teacher');
      const collection = pt === 'student' ? STUDENT_COLLECTION : TEACHER_COLLECTION; const keys = pt === 'student' ? STUDENT_ID_KEYS : TEACHER_ID_KEYS; const kind = pt === 'student' ? 'student' : 'teacher';
      if (!hasRefSync(collection, pid, keys, kind)) addError(errors, 'party_id', `unknown party reference: ${pid}`);
    }
    const vid = own(rec, 'vendor_id'); if (vid != null && String(vid).trim() !== '' && !hasRefSync(VENDOR_COLLECTION, vid, VENDOR_ID_KEYS, 'vendor')) addError(errors, 'vendor_id', `unknown vendor reference: ${String(vid).trim()}`);
    const staff = own(rec, 'staff_id'); if (staff != null && String(staff).trim() !== '' && !hasRefSync(TEACHER_COLLECTION, staff, TEACHER_ID_KEYS, 'teacher')) addError(errors, 'staff_id', `unknown staff reference: ${String(staff).trim()}`);
    const linked = own(rec, 'linked_attendance_id'); if (linked != null && String(linked).trim() !== '' && !hasRefSync(STAFF_ATTENDANCE_COLLECTION, linked, STAFF_ATTENDANCE_ID_KEYS, 'staff_attendance')) addError(errors, 'linked_attendance_id', `unknown staff_attendance reference: ${String(linked).trim()}`);
  }
  if (t === 'parents') { const sid = own(rec, 'student_id'); if (sid != null && String(sid).trim() !== '' && !hasRefSync(STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student')) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`); }
  if (t === 'messages') { const sid = own(rec, 'student_id'); if (sid != null && String(sid).trim() !== '' && !hasRefSync(STUDENT_COLLECTION, sid, STUDENT_ID_KEYS, 'student')) addError(errors, 'student_id', `unknown student reference: ${String(sid).trim()}`); }

  return { ok: errors.length === 0, errors };
}

/** No duplicate `uid`. `teacher_id` school id != `uid` auth id; `uid!==teacher_id` allowed. */
export async function checkNoDuplicateUid(db, teacher = {}, opts = {}) {
  const errors = [];
  const uid = teacher && teacher.uid != null ? String(teacher.uid).trim() : '';
  if (uid === '') return { ok: true, errors };
  if (uid === '__proto__') return { ok: false, errors: [{ field: 'uid', message: 'unsafe uid `__proto__` rejected' }] };
  const excludeTeacherId = opts.excludeTeacherId ?? teacher.teacher_id ?? teacher.id ?? null;
  let docs = [];
  try {
    if (db && typeof db.collection === 'function') {
      const snap = await db.collection(TEACHER_COLLECTION).get();
      docs = (snap && Array.isArray(snap.docs) ? snap.docs : []).map((d) => ({ id: d.id, ...((d.data ? d.data() : d) || {}) }));
    }
  } catch { docs = []; }
  for (const d of docs) {
    const otherUid = d && d.uid != null ? String(d.uid).trim() : '';
    if (otherUid !== uid) continue;
    const otherId = String(d.teacher_id ?? d.id ?? '').trim();
    if (excludeTeacherId != null && otherId === String(excludeTeacherId).trim()) continue;
    if (otherId === safeDocId(excludeTeacherId ?? '')) continue;
    errors.push({ field: 'uid', message: `duplicate uid: ${uid}` });
    break;
  }
  return { ok: errors.length === 0, errors };
}

/** No-overwrite create. `.get()` reject `already exists`; no silent merge; no `.set` overwrite. */
export async function createIfAbsent(db, collection, id, doc = {}) {
  if (!db || typeof db.collection !== 'function') throw new Error('createIfAbsent requires db');
  const name = safeCollectionName(collection);
  const docId = safeDocId(id);
  if (docId === '__proto__') throw new Error('invalid-argument: unsafe id `__proto__`');
  const ref = db.collection(name).doc(docId);
  // atomic create-if-absent; no check-then-set, no `.set`, no silent merge, no overwriting.
  if (typeof ref.create !== 'function') throw new Error('invalid-argument: atomic `.create` required');
  try { await ref.create(safeDoc(doc)); }
  catch (e) { if (/already exists|ALREADY_EXISTS/i.test(String(e?.message || e))) throw new Error(`already exists: ${name}/${docId}`); throw e; }
  return { collection: name, id: docId };
}

/** Append-only id helper: `.get()` reject already exists. */
export async function assertNotExists(db, collection, id) {
  const name = safeCollectionName(collection);
  const docId = safeDocId(id);
  const snap = await db.collection(name).doc(docId).get();
  if (snap && snap.exists) throw new Error(`already exists: ${name}/${docId}`);
  return true;
}

export { isScalar };
