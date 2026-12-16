// Trusted shared-worksheet server boundary. Server verified ID tokens + server-side role + school/teacher scope.
// ECOSYSTEM HIERARCHY: PASMS → Pedalion → Skorz → Class Glasses. PASMS first + focus point + matching + scoring + matching output; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components.
// No renderer key + no answer contents in list/render + no secrets + no silently overwriting + no invented.
//
// CHANGE-NOTE 2026-12-11
// CHANGED: Trusted registration + safe render + key + sheet + per-question + event/outbox + cloud Firestore wiring + no key leaks; canonical PASMS-first hierarchy documented; matching + scoring unchanged.
// CURRENT-GOAL: PASMS + Pedalion + Skorz + Class Glasses shared `worksheets` + `question_results` + `assessment_results` + `grades` + `messages`; PASMS matching + scoring + matching output + matching `version`, `key_version`, `external_ref_id`, matching `worksheets`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`.
// OTHER-APPS: Pedalion register printed + online; Skorz `answer-key` + scan; Class Glasses safe shared ids + aggregate; PASMS `gradeFromPercent`.
// PEDALION-ATTENTION: Canonical worksheet_id + printed QR + answer key + answer sheet + per-question + points + printed + online + `sync_pending`; no secrets.
// VERIFY: node --test tests/shared-worksheets-trusted.test.mjs tests/shared-worksheets-api.test.mjs tests/worksheet-firestore-rules.test.mjs; full + emulator + cloud checks if available.
//
// PASMS-HANDOFF:
// from_app: Pedalion
// to_app: All
// status: in-progress
// what: Trusted shared worksheet + key/sheet + QR + per-question + event sync + safe output + school + teacher + school scope.
// data_contract: worksheet_id,answer_key,answer_sheet,question_ids,points_per_question,total_points,source_app,external_ref_id,pasms_user_id,student_id,school_id,class_id,teacher_id,assessment_name,assessment_type,subject,term,points_scored,points_possible,percent,score_percent,date_taken,scanned_at,incorrect_items,feedback_note,question_results,sync_pending
// notes: no `class_id` on persisted `/grades`; `gradeFromPercent`; no caller `letter/passed/level`; no overwrite + no duplicate + no secrets; `sync_pending`.
// date: 2026-12-08
// author: OpenCode

import { getFirestore } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { safeDocId } from './referential-integrity.mjs';
import { can } from './roles.mjs';
import { initFirebaseAdmin, resolveTrustedActor } from './firebase-trusted.mjs';
import { rejectSharedWorksheetSecrets, isValidWorksheetId } from '../sms/shared-worksheets.mjs';
import { registerPedalionWorksheet, registerPedalionQuiz, getWorksheet, recordQuestionResults, worksheetContentHash, verifyPrintedMultipleChoiceRegistration } from '../sms/worksheet-store.mjs';

export const SHARED_FIREBASE_PROJECT_ID = 'pacific-atlantic-sms';
export const SHARED_WORKSHEETS_COLLECTION = 'worksheets';
export const SYNC_OUTBOX_COLLECTION = 'sync_outbox';
export const SHARED_WORKSHEET_SCHEMA_VERSION = 1;

export const SHARED_WORKSHEET_EVENT_TYPES = Object.freeze([
  'worksheet.created', 'worksheet.updated', 'worksheet.published', 'worksheet.printed', 'quiz.created', 'answer_key.ready', 'printed.ready', 'sync_failed', 'synced',
]);
const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const SCRUB_KEY_RE = /password|passwd|secret|token|api[-_ ]?key|apikey|private[-_ ]?key|privatekey|access[-_ ]?key|accesskey|secret[-_ ]?key|secretkey|credential|credentials|service[-_ ]?account|serviceaccount|client[-_ ]?secret|clientsecret|bearer|session|cookie|authorization|auth|cert|renderer/i; const SECRET_VALUE_RE = /-----BEGIN(?: [A-Z]+)? PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._~+\\/=-]{12,}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{20,}/i;
const STRIP_OUTPUT_KEYS = new Set([
  'answer_key', 'answerKey', 'answerKeyBubbles', 'answer_keys', 'answer_sheets', 'answerSheet', 'answerSheetBubbles', 'answer_sheet',
  'answer', 'answer_sheet_key', 'printed_key', 'correct', 'printed_correct', 'rendered_printed_content', 'printed_content', 'rendered_content', 'rendered',
  'sync_error', 'answer_key_source', 'answer_sheet_source', 'password', 'secret', 'token', 'api_key', 'private_key', 'credential', 'service_account', '__proto__', 'prototype', 'constructor', 'renderer',
]);
const SERVER_OWNED_INPUT_KEYS = [
  'role', 'teacher_id', 'school_id', 'student_id', 'pasms_user_id', 'class_id', 'worksheet_id', 'created_by', 'source_app', 'source', 'printed_id', 'printedId',
  'shared_worksheet_id', 'sharedWorksheetId', 'printed_qr_payload', 'printed_id_verified', 'version', 'key_version', 'sync_pending', 'sync_status', 'synced_at', 'sync_error', 'sync_version', 'renderer',
];

function text(value, fallback = '') { return typeof value === 'string' && value.trim() ? value.trim() : fallback; }
function invalid(message) { throw new Error(`invalid-argument: ${message}`); }
function denied(message = 'permission-denied') { throw new Error(message); }
function isPlainObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }

/** Recursively remove secret + prototype-polluting keys; never retain key material in scrubbed output. */
export function scrubSharedWorksheetSecrets(value, _seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') { if (typeof value === 'string' && SECRET_VALUE_RE.test(value)) return null; return value; }
  if (_seen.has(value)) return null;
  _seen.add(value);
  if (Array.isArray(value)) return value.map((v) => scrubSharedWorksheetSecrets(v, _seen));
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) continue;
    if (SCRUB_KEY_RE.test(key)) continue;
    out[key] = scrubSharedWorksheetSecrets(v, _seen);
  }
  return out;
}

export const scrub = scrubSharedWorksheetSecrets;

function stripOutputKeys(value, extra = new Set(), _seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') return value;
  if (_seen.has(value)) return null;
  _seen.add(value);
  if (Array.isArray(value)) return value.map((v) => stripOutputKeys(v, extra, _seen));
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    if (STRIP_OUTPUT_KEYS.has(key) || extra.has(key) || FORBIDDEN_PROTO_KEYS.has(key) || SCRUB_KEY_RE.test(key)) continue;
    out[key] = stripOutputKeys(v, extra, _seen);
  }
  return out;
}

function safeQuestion(q = {}) {
  const out = stripOutputKeys(isPlainObject(q) ? q : {}, new Set(['correct_index', 'answerKey', 'answerKeyBubbles', 'answerSheet', 'answerSheetBubbles', 'key']));
  return out;
}

/** Student-safe printed rendering; no correct answers + no key + no private rendered source + no key + no secrets. */
export function safeRenderWorksheet(worksheet = {}) {
  const ws = scrubSharedWorksheetSecrets(worksheet || {});
  const questionsRaw = isPlainObject(ws.questions) ? ws.questions : {};
  const questions = {};
  for (const [qid, q] of Object.entries(questionsRaw)) {
    if (FORBIDDEN_PROTO_KEYS.has(qid)) continue;
    questions[qid] = safeQuestion(q || {});
  }
  return {
    worksheet_id: ws.worksheet_id || '',
    printed_id: ws.printed_id || ws.worksheet_id || '',
    printedId: ws.printedId || ws.worksheet_id || '',
    shared_worksheet_id: ws.shared_worksheet_id || ws.worksheet_id || '',
    title: ws.title || ws.name || ws.assessment_name || '',
    name: ws.name || ws.title || '',
    assessment_name: ws.assessment_name || ws.title || ws.name || '',
    subject: ws.subject || '',
    subject_id: ws.subject_id || '',
    grade: ws.grade || ws.grade_level || '',
    grade_level: ws.grade_level || ws.gradeLevel || ws.grade || '',
    gradeLevel: ws.gradeLevel || ws.grade_level || '',
    topic: ws.topic || '',
    term: ws.term || '',
    kind: ws.kind || ws.type || 'worksheet',
    assessment_type: ws.assessment_type || ws.kind || 'worksheet',
    question_ids: Array.isArray(ws.question_ids) ? ws.question_ids.map(String) : Object.keys(questions),
    questions,
    printed: ws.printed === true || ws.scannable === true,
    scannable: ws.scannable === true || ws.printed === true,
    every_page: ws.every_page === true || ws.printed === true,
    printed_qr_payload: ws.printed_qr_payload === ws.worksheet_id ? ws.worksheet_id : (ws.printed ? ws.worksheet_id : ''),
    printed_pdf_url: ws.printed_pdf_url || '',
    answer_sheet_url: ws.answer_sheet_url || '', // blank printed answer sheet, never printed key
    no_correct_answers: true,
    student_safe: true,
  };
}

export const safeWorksheetForStudent = safeRenderWorksheet;

/** Strip private + secret fields from any shared worksheet output; no key + no correct + no rendered printed + no sync error + no messages + no logs. */
export function safeSharedWorksheetOutput(worksheet = {}) { return stripOutputKeys(scrubSharedWorksheetSecrets(worksheet || {}), STRIP_OUTPUT_KEYS); }

async function verifiedActor(db, adminApp, idToken, action = 'grade.submit', resource = { type: 'worksheet' }) {
  const base = await resolveTrustedActor(adminApp, idToken, db);
  if (!can(base, action, resource)) denied('permission-denied');
  const snap = await db.collection('users').doc(base.uid).get();
  const profile = snap.exists ? (snap.data() || {}) : {};
  return {
    ...base,
    uid: base.uid,
    pasms_user_id: typeof profile.user_id === 'string' && profile.user_id ? profile.user_id : base.uid,
    school_id: typeof profile.school_id === 'string' ? profile.school_id : '',
    teacher_id: typeof profile.teacher_id === 'string' && profile.teacher_id ? profile.teacher_id : base.uid,
    student_id: typeof profile.student_id === 'string' ? profile.student_id : '',
    class_id: typeof profile.class_id === 'string' ? profile.class_id : '',
    trusted_skorz: Array.isArray(profile.trusted_apps) ? profile.trusted_apps.includes('skorz') : profile.trusted_skorz === true,
    source_app: 'server',
  };
}

function requireTeacherAdmin(actor) {
  if (!actor || !['teacher', 'admin'].includes(actor.role)) denied('permission-denied: server-side teacher/admin required');
  if (!can(actor, 'grade.submit', { type: 'worksheet' })) denied();
  return actor;
}

function schoolMatches(actor, worksheet = {}) {
  const worksheet_school_id = typeof worksheet.school_id === 'string' ? worksheet.school_id.trim() : '';
  const actor_school_id = typeof actor.school_id === 'string' ? actor.school_id.trim() : '';
  if (!worksheet_school_id || !actor_school_id) return false; // no empty school_id match + no invented school.
  return worksheet_school_id === actor_school_id;
}

function teacherMatches(actor, worksheet = {}) {
  if (actor.role === 'admin') return true;
  return worksheet.teacher_id === actor.uid || worksheet.teacher_id === actor.teacher_id || worksheet.created_by === actor.uid || worksheet.pasms_user_id === actor.pasms_user_id;
}

function assertWorksheetScope(actor, worksheet, { key = false } = {}) {
  if (!schoolMatches(actor, worksheet)) denied('permission-denied: school scope');
  if (actor.role !== 'admin') {
    const own = teacherMatches(actor, worksheet);
    const trustedSkorz = key && actor.trusted_skorz === true;
    if (!own && !trustedSkorz) denied('permission-denied: teacher scope');
  }
  return true;
}

function sanitizeClientWorksheetInput(input = {}) {
  rejectSharedWorksheetSecrets(input);
  const source = isPlainObject(input) ? input : invalid('worksheet object required');
  const safe = scrubSharedWorksheetSecrets(source); // secrets in any unrelated field rejected first, not silently accepted.
  // Re-clone after rejecting; scrubbing only output cannot sanitize unsafe server writes.
  const cloned = JSON.parse(JSON.stringify(source, (key, value) => FORBIDDEN_PROTO_KEYS.has(key) ? undefined : value));
  for (const key of SERVER_OWNED_INPUT_KEYS) delete cloned[key];
  delete cloned.synced_at_alias;
  return { ...cloned, source_app: 'pedalion', source: 'pedalion' }; // then registerPedalionWorksheet re-forces server-owned fields.
}

export async function registerSharedWorksheet(db, adminApp, idToken, input = {}, opts = {}) {
  const actor = requireTeacherAdmin(await verifiedActor(db, adminApp, idToken, 'grade.submit', { type: 'worksheet' }));
  const kind = text(opts.kind ?? input.kind ?? input.assessment_type ?? input.type, 'worksheet');
  const safeInput = sanitizeClientWorksheetInput(input);
  const result = await registerPedalionWorksheet(db, { ...safeInput, kind, printed_id_verified: undefined }, actor);
  if (result.status === 'created') {
    const worksheet = await getWorksheet(db, result.worksheet_id);
    await publishSharedWorksheetEvent(db, {
      event_id: safeDocId(`event-${result.worksheet_id}-${kind}-created-${worksheet?.version || 1}`),
      event_type: kind === 'quiz' ? 'quiz.created' : 'worksheet.created',
      worksheet_id: result.worksheet_id,
      source_app: 'pedalion', source_id: safeInput.source_id ?? safeInput.id ?? safeInput.assignment_id ?? result.worksheet_id,
      external_ref_id: safeInput.external_ref_id || `pedalion-worksheet-${safeDocId(safeInput.source_id ?? safeInput.id ?? result.worksheet_id)}`,
      pasms_user_id: actor.pasms_user_id || actor.uid,
      teacher_id: actor.teacher_id || actor.uid,
      school_id: actor.school_id || '', class_id: actor.class_id || '',
      kind, assessment_type: kind, version: worksheet?.version || 1, key_version: worksheet?.key_version || 1,
      created_at: new Date().toISOString(), sync_pending: true, sync_status: 'pending', synced_at: '', sync_error: '', schema_version: SHARED_WORKSHEET_SCHEMA_VERSION,
      client_request_id: safeInput.client_request_id || '', request_id: safeInput.request_id || safeInput.client_request_id || '',
    });
    if (result.printed_qr_payload) {
      await publishSharedWorksheetEvent(db, { event_id: safeDocId(`event-${result.worksheet_id}-printed-ready`), event_type: 'printed.ready', worksheet_id: result.worksheet_id, source_app: 'pedalion', kind, version: 1, key_version: 1, created_at: new Date().toISOString(), sync_pending: true, sync_status: 'pending' });
      await publishSharedWorksheetEvent(db, { event_id: safeDocId(`event-${result.worksheet_id}-answer-key-ready`), event_type: 'answer_key.ready', worksheet_id: result.worksheet_id, source_app: 'pedalion', kind, version: 1, key_version: 1, created_at: new Date().toISOString(), sync_pending: true, sync_status: 'pending' });
    }
  }
  return result; // no answer key + no answer sheet + no rendered key + no secrets + no renderer claimed role.
}

export async function registerPedalionSharedWorksheet(db, adminApp, idToken, input = {}) { return registerSharedWorksheet(db, adminApp, idToken, input, { kind: input.kind || 'worksheet' }); }
export async function registerPedalionSharedQuiz(db, adminApp, idToken, input = {}) { return registerSharedWorksheet(db, adminApp, idToken, { ...input, kind: 'quiz' }, { kind: 'quiz' }); }

export async function getSharedWorksheet(db, adminApp, idToken, { worksheet_id, include_key = false } = {}) {
  const actor = requireTeacherAdmin(await verifiedActor(db, adminApp, idToken));
  if (!isValidWorksheetId(worksheet_id)) invalid('worksheet_id must be 6-digit numeric string');
  const worksheet = await getWorksheet(db, worksheet_id);
  if (!worksheet) throw new Error('not-found: worksheet not found');
  assertWorksheetScope(actor, worksheet, { key: include_key });
  if (include_key) return getWorksheetAnswerKey(db, adminApp, idToken, { worksheet_id }); // separate server-only key read; verified again.
  return safeRenderWorksheet(worksheet); // safe student + printed render output; raw `worksheets` not exposed.
}

export async function listSharedWorksheets(db, adminApp, idToken, { kind, source_app, school_id, teacher_id, subject_id, grade, term, assessment_type, worksheet_id, limit = 50, cursor } = {}) {
  const actor = requireTeacherAdmin(await verifiedActor(db, adminApp, idToken));
  const rows = await listRawWorksheets(db);
  let out = rows.filter((w) => assertScopeNoThrow(actor, w));
  if (worksheet_id) out = out.filter((w) => w.worksheet_id === worksheet_id);
  if (kind) out = out.filter((w) => w.kind === kind || w.assessment_type === kind || w.type === kind);
  if (source_app) out = out.filter((w) => w.source_app === source_app || w.source === source_app);
  if (school_id) out = out.filter((w) => w.school_id === school_id); // extra filter can't widen scope.
  if (teacher_id) out = out.filter((w) => w.teacher_id === teacher_id); // extra filter can't widen scope.
  if (subject_id) out = out.filter((w) => w.subject_id === subject_id);
  if (grade) out = out.filter((w) => w.grade === grade || w.grade_level === grade || w.gradeLevel === grade);
  if (term) out = out.filter((w) => w.term === term);
  if (assessment_type) out = out.filter((w) => w.assessment_type === assessment_type);
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  const start = cursor ? Math.max(0, Number(cursor) || 0) : 0;
  const page = out.slice(start, start + safeLimit);
  return { worksheets: page.map(safeRenderWorksheet), next_cursor: start + safeLimit < out.length ? String(start + safeLimit) : null, total: out.length };
}

async function listRawWorksheets(db) {
  const snap = await db.collection(SHARED_WORKSHEETS_COLLECTION).get();
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) })).sort((a, b) => String(a.worksheet_id).localeCompare(String(b.worksheet_id)));
}

function assertScopeNoThrow(actor, worksheet) { try { assertWorksheetScope(actor, worksheet); return true; } catch { return false; } }

export async function getWorksheetAnswerKey(db, adminApp, idToken, { worksheet_id, trusted_skorz } = {}) {
  const actor = requireTeacherAdmin(await verifiedActor(db, adminApp, idToken));
  if (!isValidWorksheetId(worksheet_id)) invalid('worksheet_id must be 6-digit numeric string');
  const worksheet = await getWorksheet(db, worksheet_id);
  if (!worksheet) throw new Error('not-found: worksheet not found');
  assertWorksheetScope(actor, worksheet, { key: true });
  // `trusted_skorz` request hint is insufficient; `actor.trusted_skorz` comes from verified `/users`, not client.
  void trusted_skorz;
  return scrubSharedWorksheetSecrets({
    worksheet_id, key_version: worksheet.key_version || 1, answer_key: worksheet.answer_key || {}, answer_sheet: worksheet.answer_sheet ?? '',
    question_ids: Array.isArray(worksheet.question_ids) ? worksheet.question_ids : [], points_per_question: worksheet.points_per_question || {},
    total_points: typeof worksheet.total_points === 'number' ? worksheet.total_points : null, source_app: worksheet.source_app || 'pedalion', external_ref_id: worksheet.external_ref_id || '',
  }); // total_points null not invented; printed output requires verified total.
}

const UPDATE_ALLOWED_FIELDS = new Set([
  'title', 'name', 'assessment_name', 'description', 'subject', 'subject_id', 'grade', 'grade_level', 'gradeLevel', 'topic', 'term',
  'printed_pdf_url', 'answer_sheet_url'
]);
const UPDATE_PROTECTED_FIELDS = new Set([
  'worksheet_id', 'printed_id', 'printedId', 'shared_worksheet_id', 'sharedWorksheetId', 'worksheetId', 'id', 'assignment_id', 'original_slug', 'printed_id_verified',
  'source', 'source_app', 'source_id', 'source_type', 'kind', 'assessment_type', 'external_ref_id', 'created_at', 'created_by', 'teacher_id', 'school_id', 'class_id', 'pasms_user_id',
  'answer_key', 'answerKey', 'answerKeyBubbles', 'answer_sheet', 'answerSheet', 'answer_sheets', 'answer_keys', 'answerSheetBubbles', 'answer_sheet_key', 'printed_key',
  'question_ids', 'questionIds', 'questions', 'points_per_question', 'pointsPerQuestion', 'total_points', 'totalPoints', 'question_count', 'correct', 'options',
  'printed', 'scannable', 'format', 'every_page', 'printed_qr_payload', 'printed_id', 'printedId', 'key_version', 'version', 'schema_version', 'rendered', 'rendered_printed_content',
  'printed_content', 'rendered_content', 'no_correct_answers', 'rendered_printed', 'rendered_content', 'rendered_printed_content', 'sync_pending', 'sync_status', 'synced_at', 'sync_error', 'sync_version', 'renderer',
]);
const updateQueues = new WeakMap();

function conflictResult(worksheet_id, current_version, reason = 'version conflict; no overwriting') { return { status: 'conflict', written: 0, duplicate: false, skippedDuplicates: 0, worksheet_id, version: current_version || 0, error_code: 'conflict', reason }; }

export async function updateSharedWorksheet(db, adminApp, idToken, worksheet_id, { version, patch = {}, changes = {} } = {}) {
  const actor = requireTeacherAdmin(await verifiedActor(db, adminApp, idToken));
  if (!isValidWorksheetId(worksheet_id)) invalid('worksheet_id must be 6-digit numeric string');
  if (!Number.isInteger(version)) invalid('explicit integer version required');
  rejectSharedWorksheetSecrets(patch); rejectSharedWorksheetSecrets(changes);
  const requestedPatch = { ...(isPlainObject(changes) ? changes : {}), ...(isPlainObject(patch) ? patch : {}) };
  for (const key of Object.keys(requestedPatch)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) throw new Error(`secret field rejected: ${key}`);
    if (UPDATE_PROTECTED_FIELDS.has(key)) invalid(`protected field cannot be patched: ${key}`);
    if (!UPDATE_ALLOWED_FIELDS.has(key)) invalid(`field cannot be patched: ${key}`);
  }
  const safePatch = scrubSharedWorksheetSecrets(requestedPatch);
  const current = await getWorksheet(db, worksheet_id);
  if (!current) throw new Error('not-found: worksheet not found');
  assertWorksheetScope(actor, current);
  if ((current.version || 0) !== version) return conflictResult(worksheet_id, current.version || 0);
  const ref = db.collection(SHARED_WORKSHEETS_COLLECTION).doc(worksheet_id);

  const atomicUpdate = async (tx, read, write) => {
    const snap = await read(ref);
    if (!snap.exists) throw new Error('not-found: worksheet not found');
    const fresh = snap.data() || {};
    assertWorksheetScope(actor, fresh);
    if ((fresh.version || 0) !== version) return conflictResult(worksheet_id, fresh.version || 0);
    const updated = { ...fresh, ...safePatch, worksheet_id, version: version + 1, updated_at: new Date().toISOString() };
    updated.content_hash = worksheetContentHash(updated);
    await write(ref, updated);
    return { status: 'updated', written: 1, duplicate: false, skippedDuplicates: 0, worksheet_id, version: version + 1, error_code: null }; // no key output
  };

  if (typeof db.runTransaction === 'function') return db.runTransaction((tx) => atomicUpdate(tx, (r) => tx.get(r), (r, data) => tx.set(r, data)));
  if (typeof db.transaction === 'function') {
    const prior = updateQueues.get(db) || Promise.resolve();
    const run = prior.catch(() => {}).then(() => db.transaction((tx) => atomicUpdate(tx, (r) => r.get(), (r, data) => r.set(data))));
    updateQueues.set(db, run); try { return await run; } finally { if (updateQueues.get(db) === run) updateQueues.delete(db); }
  }
  // check-then-set fallback only for minimal Firestore-compatible stores; production uses runTransaction.
  return atomicUpdate(null, (r) => r.get(), (r, data) => r.set(data));
}

export async function markSharedWorksheetPrinted(db, adminApp, idToken, worksheet_id, input = {}) {
  rejectSharedWorksheetSecrets(input);
  const actor = requireTeacherAdmin(await verifiedActor(db, adminApp, idToken, 'grade.submit', { type: 'worksheet' }));
  if (!isValidWorksheetId(String(worksheet_id || ''))) invalid('worksheet_id must be 6-digit numeric string');
  if (Object.prototype.hasOwnProperty.call(input, 'worksheet_id') && String(input.worksheet_id) !== String(worksheet_id)) invalid('worksheet_id conflict');
  const worksheet = await getWorksheet(db, String(worksheet_id));
  if (!worksheet) throw new Error('not-found: worksheet not found');
  assertWorksheetScope(actor, worksheet);
  const verified = verifyPrintedMultipleChoiceRegistration(worksheet); // actual rendered + printed key + answer sheet + QR + per-page + per-question + `worksheet_id` + `key_version` + `version` verified; no invented.
  if (!verified) return { status: 'needs_review', needs_review: true, sync_pending: true, sync_status: 'needs_review', sync_error: 'verified printed key + answer_sheet + QR + rendered + per-page + per-question + points + match required', worksheet_id, printed_id: worksheet_id, printed_qr_payload: '', sync_version: worksheet.sync_version || 0 };
  const event = await publishSharedWorksheetEvent(db, {
    event_id: safeDocId(`event-${worksheet_id}-printed`), event_type: 'worksheet.printed', worksheet_id, source_app: 'pedalion',
    source_id: worksheet.source_id || '', external_ref_id: worksheet.external_ref_id || '', pasms_user_id: worksheet.pasms_user_id || actor.pasms_user_id || actor.uid,
    teacher_id: worksheet.teacher_id || actor.teacher_id || actor.uid, school_id: worksheet.school_id || actor.school_id || '', class_id: worksheet.class_id || '',
    kind: worksheet.kind || 'worksheet', assessment_type: worksheet.assessment_type || worksheet.kind || 'worksheet', version: worksheet.version || 1, key_version: worksheet.key_version || 1,
    created_at: new Date().toISOString(), sync_pending: true, sync_status: 'pending', sync_version: worksheet.sync_version || 0,
  });
  return { status: event.status === 'duplicate' ? 'duplicate' : 'printed', duplicate: event.status === 'duplicate', worksheet_id, printed_id: worksheet_id, printedId: worksheet_id, shared_worksheet_id: worksheet_id, sharedWorksheetId: worksheet_id, printed_qr_payload: worksheet_id, printed_render: safeRenderWorksheet(worksheet), no_correct_answers: true, key_version: worksheet.key_version, version: worksheet.version, sync_pending: true, sync_status: 'pending', sync_error: '', sync_version: worksheet.sync_version || 0, event };
}

export async function recordSharedQuestionResults(db, adminApp, idToken, input = {}) {
  rejectSharedWorksheetSecrets(input);
  const actor = requireTeacherAdmin(await verifiedActor(db, adminApp, idToken, 'grade.submit', { type: 'question_result' }));
  const worksheet_id = text(input.worksheet_id);
  if (!isValidWorksheetId(worksheet_id)) invalid('worksheet_id must be 6-digit numeric string');
  const worksheet = await getWorksheet(db, worksheet_id);
  if (!worksheet) throw new Error('not-found: worksheet not found');
  assertWorksheetScope(actor, worksheet);
  const student_id = text(input.student_id);
  if (!student_id) invalid('student_id required');
  const class_id = text(input.class_id ?? input.classId, '');
  if (class_id) await assertClassScopeAndRoster(db, actor, class_id, student_id);
  else if (actor.role !== 'admin') invalid('class_id required; the student must be on the class roster');
  const scan_ref_input = input.external_ref_id ?? input.scan_id ?? input.result_id; if (typeof scan_ref_input !== 'string' || !scan_ref_input.trim()) invalid('external_ref_id required; no invented'); const scan_ref = scan_ref_input.trim();
  const rawResults = Array.isArray(input.results) ? input.results : (Array.isArray(input.question_results) ? input.question_results : (Array.isArray(input.detections) ? input.detections : (Array.isArray(input.answers) ? input.answers : [])));
  if (!rawResults.length) invalid('results required');
  const allowed_qids = Array.isArray(worksheet.question_ids) ? worksheet.question_ids.map(String) : Object.keys(worksheet.questions || {});
  const results = rawResults.map((r) => {
    if (!r || typeof r !== 'object') invalid('question result record required');
    if (JSON.stringify(r).includes('__unreviewed__')) invalid('__unreviewed__ blocks confirm');
    const question_id = text(r.question_id ?? r.id);
    if (!allowed_qids.includes(question_id)) invalid(`question_id ${question_id} not in worksheet`);
    const external_ref_id = typeof r.external_ref_id==='string' && r.external_ref_id.trim() ? r.external_ref_id.trim() : ''; if (!external_ref_id) invalid(`question_results external_ref_id required for ${question_id}; no invented`); // no scan-derived invented per-question id.
    return {
      worksheet_id, student_id, question_id, correct: r.correct === true, points_awarded: r.points_awarded ?? r.pointsAwarded ?? 0, points_possible: r.points_possible ?? r.pointsPossible ?? worksheet.points_per_question?.[question_id] ?? 0,
      response: r.response == null ? '' : String(r.response), subject_id: text(r.subject_id ?? r.subject, worksheet.subject_id || 'general'), term: text(r.term, worksheet.term || ''),
      graded_by: actor.uid, graded_at: text(r.graded_at, ''), source_app: input.source_app === 'pedalion' ? 'pedalion' : 'skorz', external_ref_id,
      class_id, teacher_id: actor.teacher_id || actor.uid, school_id: actor.school_id || '', pasms_user_id: actor.pasms_user_id || actor.uid,
    };
  });
  return recordQuestionResults(db, results, { graded_by: actor.uid });
}

async function assertClassScopeAndRoster(db, actor, class_id, student_id) {
  const snap = await db.collection('classes').doc(class_id).get();
  if (!snap.exists) throw new Error('not-found: class not found');
  const cls = snap.data() || {}; const cls_school_id=typeof cls.school_id==='string'?cls.school_id.trim():''; const actor_school_id=typeof actor.school_id==='string'?actor.school_id.trim():''; if(!cls_school_id) denied('permission-denied: class school_id required'); if(!actor_school_id||cls_school_id!==actor_school_id) denied('permission-denied: school scope'); if(!cls.teacher_id) denied('permission-denied: class teacher_id required'); if(actor.role !== 'admin'){ if(cls.teacher_id!==actor.uid&&cls.teacher_id!==actor.teacher_id) denied('permission-denied: teacher scope'); } if(!Array.isArray(cls.student_ids)||!cls.student_ids.length||!cls.student_ids.map(String).includes(student_id)) denied('permission-denied: student not on class roster; verified `classes.student_ids` required'); return true;
}

function safeSyncError(error) {
  const message = String(error?.message || error || 'sync_failed');
  if (/answer[_ ]key|answer[_ ]sheet|private key|secret|token|password|credential|api key/i.test(message)) return 'sync_failed; no key output; inspect trusted diagnostics';
  return message.slice(0, 240).replace(/answer[^;,\n]*/ig, 'answer [redacted]');
}

function eventId(value) { return safeDocId(value); }


const eventQueues = new WeakMap();

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).filter((k) => value[k] !== undefined && !FORBIDDEN_PROTO_KEYS.has(k)).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

function eventContentHash(event = {}) {
  const volatile = new Set(['sync_pending','sync_status','synced_at','sync_error','sync_version','retry_count','next_retry_at','created_at']);
  const immutable = Object.fromEntries(Object.entries(event).filter(([k]) => !volatile.has(k) && k !== 'content_hash'));
  return createHash('sha256').update(stableStringify(immutable)).digest('hex');
}

async function withEventLock(db, event_id, fn) {
  let perDb = eventQueues.get(db); if (!perDb) { perDb = new Map(); eventQueues.set(db, perDb); }
  const prior = perDb.get(event_id) || Promise.resolve(); const run = prior.catch(() => {}).then(fn); perDb.set(event_id, run);
  try { return await run; } finally { if (perDb.get(event_id) === run) perDb.delete(event_id); }
}

function eventDuplicate(event_id) { return { status: 'duplicate', duplicate: true, skippedDuplicates: 1, written: 0, event_id, error_code: 'duplicate' }; }
function eventConflict(event_id) { return { status: 'conflict', duplicate: false, skippedDuplicates: 0, written: 0, event_id, error_code: 'conflict' }; }

export async function publishSharedWorksheetEvent(db, input = {}) {
  rejectSharedWorksheetSecrets(input);
  if (Object.keys(input).includes('__proto__')) throw new Error('secret field rejected: __proto__');
  const event_id = eventId(text(input.event_id, `event-${input.worksheet_id}-${input.event_type}-${input.version || 1}`));
  if (!event_id) invalid('event_id required');
  const event_type = text(input.event_type, 'synced');
  if (!SHARED_WORKSHEET_EVENT_TYPES.includes(event_type)) invalid(`unknown event_type ${event_type}`);
  const worksheet_id = text(input.worksheet_id);
  if (!isValidWorksheetId(worksheet_id)) invalid('worksheet_id must be 6-digit numeric string');
  const event = scrubSharedWorksheetSecrets({
    event_id, event_type, worksheet_id, source_app: text(input.source_app, 'pedalion'), source_id: text(input.source_id, ''), external_ref_id: text(input.external_ref_id, ''),
    pasms_user_id: text(input.pasms_user_id, ''), teacher_id: text(input.teacher_id, ''), school_id: text(input.school_id, ''), class_id: text(input.class_id, ''),
    kind: text(input.kind, 'worksheet'), assessment_type: text(input.assessment_type, input.kind || 'worksheet'), version: Number.isInteger(input.version) ? input.version : 1,
    key_version: Number.isInteger(input.key_version) ? input.key_version : 1, created_at: text(input.created_at, new Date().toISOString()),
    sync_pending: input.sync_pending !== false, sync_status: text(input.sync_status, input.sync_pending === false ? 'synced' : 'pending'), synced_at: text(input.synced_at, ''),
    sync_error: safeSyncError(input.sync_error || ''), schema_version: Number.isInteger(input.schema_version) ? input.schema_version : SHARED_WORKSHEET_SCHEMA_VERSION,
    client_request_id: text(input.client_request_id, ''), request_id: text(input.request_id, ''), retry_count: Number.isInteger(input.retry_count) ? input.retry_count : 0,
    next_retry_at: text(input.next_retry_at, ''), sync_version: Number.isInteger(input.sync_version) ? input.sync_version : 0,
  });
  const content_hash = eventContentHash(event); const eventWithHash = { ...event, content_hash };
  const ref = db.collection(SYNC_OUTBOX_COLLECTION).doc(event_id);
  return withEventLock(db, event_id, async () => {
    const existing = await ref.get();
    if (existing.exists) { const old = existing.data() || {}; return old.content_hash === content_hash ? eventDuplicate(event_id) : eventConflict(event_id); }
    if (typeof ref.create !== 'function') invalid('atomic `.create` required');
    try { await ref.create(eventWithHash); }
    catch (e) { if (/already exists|ALREADY_EXISTS/i.test(String(e?.message || e))) { const snap = await ref.get(); const old = snap.data() || {}; return old.content_hash === content_hash ? eventDuplicate(event_id) : eventConflict(event_id); } throw e; }
    return { status: 'created', duplicate: false, skippedDuplicates: 0, written: 1, event_id, error_code: null };
  });
}

export async function processSharedWorksheetOutbox(db, { handler = async () => ({ ok: true }), limit = 50, now = () => new Date().toISOString() } = {}) {
  const snap = await db.collection(SYNC_OUTBOX_COLLECTION).get();
  let rows = snap.docs.map((d) => ({ id: d.id, ref: d.ref || db.collection(SYNC_OUTBOX_COLLECTION).doc(d.id), ...(d.data() || {}) }));
  rows = rows.filter((e) => e.sync_pending !== false && e.sync_status !== 'synced').slice(0, Math.max(1, Math.min(Number(limit) || 50, 200)));
  let synced = 0; let failed = 0; let duplicate = 0; let conflict = 0;
  for (const event of rows) {
    const ref = event.ref || db.collection(SYNC_OUTBOX_COLLECTION).doc(event.id || event.event_id);
    try {
      const result = await handler(scrubSharedWorksheetSecrets(event));
      if (result?.duplicate) duplicate++;
      if (result?.conflict) conflict++;
      const updated = { ...event, sync_pending: false, sync_status: 'synced', synced_at: now(), sync_error: '', sync_version: (Number(event.sync_version) || 0) + 1 };
      delete updated.ref;
      await ref.set(updated);
      synced++;
    } catch (e) {
      failed++;
      const retry_count = (Number(event.retry_count) || 0) + 1;
      const backoff_ms = Math.min(60_000, 1000 * 2 ** Math.min(retry_count, 6));
      const updated = { ...event, sync_pending: true, sync_status: 'sync_failed', sync_error: safeSyncError(e), retry_count, next_retry_at: new Date(Date.now() + backoff_ms).toISOString(), sync_version: (Number(event.sync_version) || 0) + 1 };
      delete updated.ref;
      await ref.set(updated);
    }
  }
  return { synced, failed, duplicate, conflict, received: rows.length, sync_pending: failed, sync_status: failed ? 'sync_failed' : 'synced', synced_at: now() };
}

/** Connect trusted server to shared cloud Firestore `pacific-atlantic-sms`; service account path stays outside repo chmod600; region + rules verified separately. */
export async function createSharedCloudFirestore({ serviceAccountPath, projectId = SHARED_FIREBASE_PROJECT_ID, databaseId, opts = {} } = {}) {
  if (projectId !== SHARED_FIREBASE_PROJECT_ID && opts.allowOtherProject !== true) invalid('shared Firebase project must be pacific-atlantic-sms; pedalion-edtech excluded');
  if (projectId === 'pedalion-edtech') invalid('pedalion-edtech excluded');
  const app = initFirebaseAdmin({ serviceAccountPath, projectId });
  return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}
