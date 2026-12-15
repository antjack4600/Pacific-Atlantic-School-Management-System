// Worksheet registry + shared printed + online assignment/quiz + question result storage.
// Shared 6-digit worksheet_id; answer key + answer sheet stored server-side; matching + scoring authority remains PASMS `gradeFromPercent`.
// ECOSYSTEM HIERARCHY: PASMS → Pedalion → Skorz → Class Glasses. PASMS first + focus point + matching + scoring + matching output; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components.
//
// CHANGE-NOTE 2026-12-11
// CHANGED: Atomic no-overwrite registry + centralized numeric worksheet_id minting + Pedalion registration + printed + online + sync; safeClone shared references + rendered answer_sheet matching; canonical PASMS-first hierarchy documented; scoring unchanged.
// CURRENT-GOAL: Pedalion + PASMS + Skorz + Class Glasses share worksheet_id + answer_key + answer_sheet + per-question + QR + result safely; PASMS matching + scoring first.
// OTHER-APPS: Pedalion registers + prints; Skorz reads key + answer sheet + scans; Class Glasses reads + aggregates; PASMS `gradeFromPercent`.
// PEDALION-ATTENTION: Reserve worksheet_id before print; printed + scan-able QR `worksheet_id`; no answers in QR; printed student output key-free; verified key + points + rendered + `answer_sheet`.
// VERIFY: node --test tests/worksheet-id-minting.test.mjs tests/worksheet-store.test.mjs; full test + dist + SMOKE=1.
//
// PASMS-HANDOFF:
// from_app: Pedalion
// to_app: All
// status: in-progress
// what: Canonical no-overwrite shared worksheet registry + numeric worksheet_id + printed QR + key + sheet + per-question + result.
// data_contract: worksheet_id,answer_key,answer_sheet,question_ids,points_per_question,total_points,source_app,external_ref_id,pasms_user_id,student_id,school_id,class_id,teacher_id,assessment_name,assessment_type,subject,term,points_scored,points_possible,percent,score_percent,date_taken,scanned_at,incorrect_items,feedback_note,question_results,sync_pending
// notes: no duplicate worksheet_id/source_app+source_id/source_app+external_ref_id/result external_ref_id; no silently overwriting + no invented + no secrets; `sync_pending`.
// date: 2026-12-08
// author: OpenCode

import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { safeDocId } from '../app/referential-integrity.mjs';
import { rejectSharedWorksheetSecrets } from './shared-worksheets.mjs';

const WORKSHEETS = 'worksheets';
const QUESTION_RESULTS = 'question_results';
const ID_SEQUENCES = 'id_sequences';
const ID_SEQUENCE_DOC = 'worksheets';
const ID_RE = /^\d{6}$/;
const FIRST_WORKSHEET_ID = 100001;
const LAST_WORKSHEET_ID = 999999;
const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function text(value, fallback = '') { return typeof value === 'string' && value.trim() ? value.trim() : fallback; }
function isPlainObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function invalid(message) { throw new Error(`invalid-argument: ${message}`); }
function safeClone(value, seen = new WeakMap()) {
  if (value === null || typeof value !== 'object') return value;
  if (value === undefined) return undefined;
  if (seen.has(value)) return seen.get(value);
  if (Array.isArray(value)) {
    const out = [];
    seen.set(value, out);
    for (let i = 0; i < value.length; i++) out[i] = safeClone(value[i], seen);
    return out;
  }
  const out = {};
  seen.set(value, out);
  for (const [key, v] of Object.entries(value)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) continue;
    out[key] = safeClone(v, seen);
  }
  return out;
}

function safeClonePreserving(value) { return safeClone(value); }

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).filter((k) => value[k] !== undefined && !FORBIDDEN_PROTO_KEYS.has(k)).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

function sha256(value) { return createHash('sha256').update(value).digest('hex'); }

export function worksheetContentHash(ws = {}) {
  const volatile = new Set([
    'created_at', 'updated_at', 'sync_pending', 'sync_status', 'synced_at', 'sync_error', 'sync_version', 'version', 'id',
    'worksheet_id', 'printed_id', 'printedId', 'shared_worksheet_id', 'sharedWorksheetId', 'printed_qr_payload', 'printed_id_verified',
  ]);
  const immutable = Object.fromEntries(Object.entries(ws).filter(([key]) => !volatile.has(key)));
  return sha256(stableStringify(immutable));
}

export function isValidWorksheetId(id) { return typeof id === 'string' && ID_RE.test(id); }

function assertId(id) {
  if (!isValidWorksheetId(id)) invalid('worksheet_id must be a 6-digit numeric string');
}

function qids(questions) {
  if (Array.isArray(questions)) return questions.map((q, i) => text(q?.question_id ?? q?.questionId ?? q?.id, `q${i + 1}`)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  return Object.keys(questions || {}).filter((k) => /^q\d+$/.test(k)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

function normalizeQuestions(rawQuestions = {}) {
  if (Array.isArray(rawQuestions)) {
    const out = {};
    rawQuestions.forEach((q, i) => {
      const question_id = text(q?.question_id ?? q?.questionId ?? q?.id, `q${i + 1}`);
      if (FORBIDDEN_PROTO_KEYS.has(question_id)) invalid('question_id forbidden');
      out[question_id] = { ...(safeClone(q) || {}), question_id };
    });
    return out;
  }
  const out = {};
  for (const [key, value] of Object.entries(rawQuestions || {})) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) continue;
    out[key] = { ...(safeClone(value) || {}), question_id: text(value?.question_id ?? value?.questionId ?? value?.id, key) };
  }
  return out;
}

function renderedQuestionIds(rendered = {}) {
  const list = rendered?.question_ids || rendered?.rendered_question_ids || rendered?.questionIds || [];
  return Array.isArray(list) ? list.map(String) : [];
}

function verifiedPrintedContract(worksheet, { printed }) {
  if (!printed) return true;
  if (!worksheet.answer_key || typeof worksheet.answer_key !== 'object') invalid('printed answer_key required + verified');
  if (worksheet.answer_sheet == null) { if (!worksheet.answer_sheet_url) invalid('printed answer_sheet required + verified'); } else if (!worksheet.answer_sheet) invalid('printed answer_sheet required + verified'); // printed blank answer sheet + matching printed key + answer sheet + QR + rendered.
  if (worksheet.printed_id !== worksheet.worksheet_id || worksheet.printedId !== worksheet.worksheet_id) invalid('printed_id must equal worksheet_id');
  if (worksheet.shared_worksheet_id && worksheet.shared_worksheet_id !== worksheet.worksheet_id) invalid('shared_worksheet_id must equal worksheet_id');
  if (worksheet.sharedWorksheetId && worksheet.sharedWorksheetId !== worksheet.worksheet_id) invalid('sharedWorksheetId must equal worksheet_id');
  if (worksheet.printed_qr_payload !== worksheet.worksheet_id) invalid('printed QR payload must equal worksheet_id; scannable QR required');
  if (worksheet.printed !== true || worksheet.scannable !== true || worksheet.every_page !== true) invalid('printed + scannable + QR per page + human worksheet_id + key + sheet + rendered + per-question verified');
  if (!Number.isInteger(worksheet.version) || worksheet.version <= 0 || !Number.isInteger(worksheet.key_version) || worksheet.key_version <= 0) invalid('version + key_version positive verified');
  const question_ids=Array.isArray(worksheet.question_ids)?worksheet.question_ids.map(String):[];
  if (!question_ids.length) invalid('question_ids required'); if (new Set(question_ids).size!==question_ids.length) invalid('duplicate question_id');
  if (worksheet.question_count!=null && worksheet.question_count!==question_ids.length) invalid('question_count does not match rendered + key + per-question ids');
  const questions=worksheet.questions||{}; const question_set=new Set(question_ids); const key_ids=Object.keys(worksheet.answer_key); const point_ids=Object.keys(worksheet.points_per_question||{}); const rendered_question_object_ids=Object.keys(questions); if(key_ids.length!==question_ids.length||!key_ids.every((qid)=>question_set.has(qid))) invalid('answer_key has extra or unmatched question ids'); if(point_ids.length!==question_ids.length||!point_ids.every((qid)=>question_set.has(qid))) invalid('points_per_question has extra or unmatched question ids'); if(rendered_question_object_ids.some((qid)=>!question_set.has(qid))) invalid('rendered questions have extra or unmatched question ids'); for (const qid of question_ids){ if(!questions[qid]) invalid(`missing rendered question ${qid}`); const q=questions[qid]; const type=q.type || q.question_type || q.questionType || ''; if(type!=='multiple_choice') invalid(`unsupported printed scan question type ${qid}`); if(!text(q.text ?? q.prompt)) invalid(`rendered question text ${qid}`); if(!Array.isArray(q.options)||!q.options.length) invalid(`options ${qid} required`); if(!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length) invalid(`correct numeric in-range ${qid}`); const key=worksheet.answer_key[qid]; if(!key || typeof key!=='object') invalid(`answer_key ${qid}`); const expected_answer=String(q.options[q.correct]); const expected_bubble=String.fromCharCode(65+q.correct); if(key.answer==null && key.bubble==null) invalid(`answer key answer|bubble required ${qid}`); if(key.answer!=null && String(key.answer)!==expected_answer) invalid(`answer key answer must match options[correct] ${qid}`); if(key.bubble!=null && String(key.bubble).trim().toUpperCase()!==expected_bubble) invalid(`answer key bubble must match correct ${qid}`); const pts=worksheet.points_per_question?.[qid]; if(typeof pts!=='number'||!Number.isFinite(pts)||pts<=0) invalid(`points_per_question ${qid} verified numeric required`); if(typeof key.points!=='number'||!Number.isFinite(key.points)||key.points!==pts) invalid(`answer_key points ${qid} must match points_per_question`); }
  const rendered=worksheet.rendered||{}; const rendered_ids=renderedQuestionIds(rendered); if(rendered.no_correct_answers!==true && worksheet.no_correct_answers!==true) invalid('rendered printed output no correct answers verified'); if(rendered.printed!==true && worksheet.rendered_printed!==true) invalid('rendered printed output required'); const renderedContent=worksheet.rendered_printed_content ?? worksheet.printed_content ?? worksheet.rendered_content ?? rendered.printed_content ?? rendered.content; if(renderedContent==null || renderedContent==='') invalid('rendered printed student-safe output + QR + key + sheet matching required'); if(rendered_ids.length!==question_ids.length || !question_ids.every((qid)=>rendered_ids.includes(qid)) || !rendered_ids.every((qid)=>question_ids.includes(qid))) invalid('rendered output question ids do not match exactly'); if(rendered.answer_key || rendered.answerKey || rendered.answer_keys || rendered.answerSheets || rendered.answer_sheets || rendered.correct || rendered.answer || rendered.bubble || rendered.answer_key_printed || rendered.printed_key || rendered.answerKeyPrinted || rendered.answerSheetKey || rendered.printed_key) invalid('rendered printed student output must not contain correct + key'); if(rendered.answer_sheet && rendered.answer_sheet!==worksheet.answer_sheet && stableStringify(rendered.answer_sheet)!==stableStringify(worksheet.answer_sheet)) invalid('rendered answer_sheet match required'); if(rendered.answerSheet && rendered.answerSheet!==worksheet.answer_sheet && stableStringify(rendered.answerSheet)!==stableStringify(worksheet.answer_sheet)) invalid('rendered answerSheet match required'); if(rendered.printed_qr_payload && rendered.partial_qr===true) invalid('QR per page + full printed rendering required');
  const renderedPageCount=rendered.page_count ?? rendered.pageCount ?? rendered.pages; if(renderedPageCount!=null && renderedPageCount!==rendered_ids.length && renderedPageCount!==1 && renderedPageCount!==rendered_ids.length) { /* page count not equated to question count; per-page QR verified separately `every_page`. */ }
  const renderedQrPayload=rendered.printed_qr_payload ?? rendered.printed_qr_payload ?? rendered.qr_payload ?? rendered.qr; if(renderedQrPayload && renderedQrPayload!==worksheet.worksheet_id) invalid('rendered QR payload `worksheet_id` mismatch'); if(rendered.per_page===false || rendered.every_page===false || rendered.qr_per_page===false || worksheet.qr_per_page===false) invalid('QR per page required');
  const renderedPrintedId=rendered.printed_id ?? rendered.printedId ?? rendered.worksheet_id ?? rendered.human_id ?? rendered.humanId; if(renderedPrintedId && String(renderedPrintedId)!==worksheet.worksheet_id) invalid('rendered printed human worksheet_id mismatch');
  for(const field of ['key_match','answer_sheet_match','rendered_match','qr_scan','qr_per_page','printed_match','rendered','printed','scannable','every_page']) if(worksheet[field]===false || rendered[field]===false) invalid(`${field} verified match required`);
  const totalPoints=question_ids.map((qid)=>worksheet.points_per_question[qid]).reduce((a,b)=>a+b,0); if(typeof worksheet.total_points!=='number'||!Number.isFinite(worksheet.total_points)||worksheet.total_points!==totalPoints) invalid('total_points does not match verified per-question points'); if(worksheet.totalPoints!=null && worksheet.totalPoints!==worksheet.total_points) invalid('totalPoints conflict'); if(worksheet.points!=null && worksheet.points!==worksheet.total_points && worksheet.points!==question_ids.length) { /* Pedalion source points not overwritten; printed points verified separately. */ }
  return true;
}

export function verifyPrintedMultipleChoiceRegistration(worksheet = {}) { try { verifiedPrintedContract(worksheet,{printed:true}); return true; } catch { return false; } }
export function printedScanReady(worksheet = {}) { return verifyPrintedMultipleChoiceRegistration(worksheet); }

/** Normalize worksheet + preserve legacy ids + verified printed + online fields; no invented key + no overwriting. */
export function normalizeWorksheet(raw = {}, { now = () => new Date().toISOString(), created_by = 'system' } = {}) {
  rejectSharedWorksheetSecrets(raw);
  const worksheet_id = String(raw.worksheet_id ?? '').trim();
  assertId(worksheet_id);
  const questions = normalizeQuestions(raw.questions || {});
  const question_ids = Array.isArray(raw.question_ids) && raw.question_ids.length ? raw.question_ids.map(String) : qids(questions);
  if (question_ids.length === 0) invalid('questions required');
  const answer_key = raw.answer_key && typeof raw.answer_key === 'object' ? safeClone(raw.answer_key) : {};
  const points_per_question = raw.points_per_question && typeof raw.points_per_question === 'object' ? safeClone(raw.points_per_question) : {};
  const total_points = typeof raw.total_points === 'number' && Number.isFinite(raw.total_points)
    ? raw.total_points
    : question_ids.reduce((s, q) => s + Number(points_per_question[q] ?? answer_key[q]?.points ?? 0), 0);
  let printed = raw.printed === true || raw.scannable === true || raw.format === 'printed' || raw.format === 'scan';
  const printedRequested = printed;
  const normalized = {
    ...safeClonePreserving(raw),
    worksheet_id,
    printed_id: worksheet_id,
    printedId: worksheet_id,
    shared_worksheet_id: raw.shared_worksheet_id ?? worksheet_id,
    sharedWorksheetId: raw.sharedWorksheetId ?? worksheet_id,
    worksheetId: raw.worksheetId ?? raw.id ?? raw.assignment_id ?? worksheet_id,
    id: raw.id ?? raw.assignment_id ?? raw.worksheetId ?? raw.printed_id ?? raw.printedId ?? worksheet_id,
    assignment_id: raw.assignment_id ?? raw.id ?? raw.source_id ?? worksheet_id,
    original_slug: raw.original_slug ?? raw.id ?? raw.assignment_id ?? raw.worksheetId ?? raw.printed_id ?? raw.printedId ?? '',
    source: String(raw.source || raw.source_app || 'pedalion'),
    source_app: String(raw.source_app || raw.source || 'pedalion'),
    source_id: text(raw.source_id ?? raw.id ?? raw.assignment_id ?? raw.worksheetId ?? raw.printed_id ?? raw.printedId ?? raw.worksheet_id, worksheet_id),
    external_ref_id: text(raw.external_ref_id ?? raw.source_id ?? raw.id ?? raw.assignment_id ?? raw.worksheetId ?? raw.printed_id ?? raw.printedId ?? raw.worksheet_id, `pedalion-worksheet-${worksheet_id}`),
    kind: text(raw.kind ?? raw.type ?? raw.assessment_type, 'worksheet'),
    assessment_type: text(raw.assessment_type ?? raw.kind ?? raw.type, 'worksheet'),
    source_type: text(raw.source_type ?? raw.type ?? raw.kind, 'worksheet'),
    title: text(raw.title ?? raw.name ?? raw.assessment_name, ''),
    name: text(raw.name ?? raw.title ?? raw.assessment_name, ''),
    assessment_name: text(raw.assessment_name ?? raw.title ?? raw.name, ''),
    subject: text(raw.subject ?? raw.subject_id, ''),
    subject_id: text(raw.subject_id ?? raw.subject, 'general'),
    grade: text(raw.grade ?? raw.grade_level ?? raw.gradeLevel, ''),
    grade_level: text(raw.grade_level ?? raw.gradeLevel ?? raw.grade, ''),
    gradeLevel: text(raw.gradeLevel ?? raw.grade_level ?? raw.grade, ''),
    topic: text(raw.topic, ''),
    term: text(raw.term, ''),
    question_count: question_ids.length,
    question_ids,
    questions,
    answer_key,
    answer_sheet: raw.answer_sheet ?? '',
    answer_sheet_url: raw.answer_sheet_url ?? '',
    printed_pdf_url: raw.printed_pdf_url ?? '',
    printed_qr_payload: printed ? worksheet_id : '',
    printed: printed,
    printed_id_verified: printed,
    scannable: printed,
    every_page: raw.every_page === true,
    key_version: Number.isInteger(raw.key_version) ? raw.key_version : 1,
    version: Number.isInteger(raw.version) ? raw.version : 1,
    schema_version: Number.isInteger(raw.schema_version) ? raw.schema_version : 1,
    points_per_question,
    total_points,
    created_at: String(raw.created_at ?? raw.createdAt ?? now()),
    created_by: String(raw.created_by ?? created_by),
    teacher_id: raw.teacher_id ?? '',
    school_id: raw.school_id ?? '',
    class_id: raw.class_id ?? raw.classId ?? '',
    pasms_user_id: raw.pasms_user_id ?? '',
    sync_pending: raw.sync_pending === true,
    sync_status: raw.sync_status ?? (raw.sync_pending ? 'sync_pending' : 'ready'),
    synced_at: raw.synced_at ?? '',
    sync_error: raw.sync_error ?? '',
    sync_version: Number.isInteger(raw.sync_version) ? raw.sync_version : 0,
  };
  for (const qid of question_ids) {
    if (!questions[qid]) invalid(`missing question ${qid}`);
    if (!text(questions[qid].text ?? questions[qid].prompt ?? questions[qid].question ?? questions[qid].statement)) invalid(`question ${qid} text required`);
    if (answer_key[qid] != null && !isPlainObject(answer_key[qid])) invalid(`answer_key ${qid} object required`);
    if (points_per_question[qid] != null && (typeof points_per_question[qid] !== 'number' || !Number.isFinite(points_per_question[qid]) || points_per_question[qid] <= 0)) invalid(`points_per_question ${qid} positive numeric required`);
  }
  if(printedRequested){
    const allMultipleChoice = question_ids.every((qid) => (questions[qid]?.type || questions[qid]?.question_type || questions[qid]?.questionType || '') === 'multiple_choice');
    if(!allMultipleChoice){
      printed=false; normalized.printed=false; normalized.scannable=false; normalized.every_page=false; normalized.printed_qr_payload=''; normalized.printed_id_verified=false; normalized.needs_review=true; normalized.sync_pending=true; normalized.sync_status='needs_review'; normalized.sync_error='unsupported printed question type; needs_review + sync_pending; no scan-ready output';
    } else verifiedPrintedContract(normalized, { printed:true });
  }
  return normalized;
}

function resultExisting(existingDoc, ws, status, error_code) {
  const existing = existingDoc.data ? (existingDoc.data() || {}) : (existingDoc || {});
  return { created: false, duplicate: status === 'duplicate', conflict: status === 'conflict', status, worksheet: { id: existingDoc.id || existing.worksheet_id || ws.worksheet_id, ...existing }, worksheet_id: existing.worksheet_id || ws.worksheet_id, error_code };
}

function classifyExisting(existingDoc, ws) {
  const existing = existingDoc.data ? (existingDoc.data() || {}) : (existingDoc || {});
  const sameHash = existing.content_hash && existing.content_hash === ws.content_hash;
  const sameSource = existing.source_app === ws.source_app && existing.source_id === ws.source_id;
  const sameExternal = existing.source_app === ws.source_app && existing.external_ref_id === ws.external_ref_id;
  const sameWorksheet = existing.worksheet_id === ws.worksheet_id;
  const samePrinted = existing.printed_id === ws.worksheet_id || existing.worksheet_id === ws.worksheet_id;
  if ((sameWorksheet || sameExternal || sameSource || samePrinted) && sameHash) return resultExisting(existingDoc, ws, 'duplicate', 'duplicate');
  return resultExisting(existingDoc, ws, 'conflict', 'conflict');
}

async function queryFirst(query) { const snap = await query.get(); return snap.docs?.[0] || null; }

function txGet(tx, refOrQuery) { return typeof tx.get === 'function' ? tx.get(refOrQuery) : refOrQuery.get(); }
function txSet(tx, ref, data) { return typeof tx.set === 'function' ? tx.set(ref, data) : ref.set(data); }
function txCreate(tx, ref, data) { if (typeof tx.create === 'function') return tx.create(ref, data); if (typeof ref.create === 'function') return ref.create(data); invalid('atomic `.create` required'); }

async function findExistingInTransaction(tx, worksheetsRef, ws) {
  const byId = await txGet(tx, worksheetsRef.doc(ws.worksheet_id));
  if (byId.exists) return classifyExisting(byId, ws);
  if (ws.external_ref_id) {
    const q = worksheetsRef.where('source_app', '==', ws.source_app).where('external_ref_id', '==', ws.external_ref_id);
    const byExternal = await queryFirstTransaction(tx, q);
    if (byExternal) return classifyExisting(byExternal, ws);
  }
  if (ws.source_id) {
    const q = worksheetsRef.where('source_app', '==', ws.source_app).where('source_id', '==', ws.source_id);
    const bySource = await queryFirstTransaction(tx, q);
    if (bySource) return classifyExisting(bySource, ws);
  }
  const printedQuery = worksheetsRef.where('printed_id', '==', ws.worksheet_id);
  const byPrinted = await queryFirstTransaction(tx, printedQuery);
  if (byPrinted) return classifyExisting(byPrinted, ws);
  return null;
}

async function queryFirstTransaction(tx, query) {
  const snap = await txGet(tx, query);
  return snap.docs?.[0] || null;
}

async function findExisting(db, ws) {
  const worksheetsRef = db.collection(WORKSHEETS);
  const byId = await worksheetsRef.doc(ws.worksheet_id).get();
  if (byId.exists) return classifyExisting(byId, ws);
  if (ws.external_ref_id) {
    const byExternal = await queryFirst(worksheetsRef.where('source_app', '==', ws.source_app).where('external_ref_id', '==', ws.external_ref_id));
    if (byExternal) return classifyExisting(byExternal, ws);
  }
  if (ws.source_id) {
    const bySource = await queryFirst(worksheetsRef.where('source_app', '==', ws.source_app).where('source_id', '==', ws.source_id));
    if (bySource) return classifyExisting(bySource, ws);
  }
  const byPrinted = await queryFirst(worksheetsRef.where('printed_id', '==', ws.worksheet_id));
  if (byPrinted) return classifyExisting(byPrinted, ws);
  return null;
}

async function putWorksheetCreateIfAbsentImpl(db, ws) {
  const existing = await findExisting(db, ws);
  if (existing) return existing;
  const ref = db.collection(WORKSHEETS).doc(ws.worksheet_id);
  const payload = safeClone(ws);
  try {
    if (typeof ref.create === 'function') await ref.create(payload);
    else await ref.set(payload);
  } catch (e) {
    const snap = await ref.get();
    if (snap.exists) return classifyExisting(snap, ws);
    throw e;
  }
  return { created: true, duplicate: false, conflict: false, status: 'created', worksheet: payload, worksheet_id: ws.worksheet_id, error_code: null };
}

export const putWorksheetCreateIfAbsent = putWorksheetCreateIfAbsentImpl;

export async function putWorksheet(db, worksheet, opts = {}) {
  const normalized = normalizeWorksheet(worksheet, opts);
  const ws = { ...normalized, content_hash: worksheetContentHash(normalized) };
  const runTransaction = typeof db.runTransaction === 'function'
    ? (fn) => db.runTransaction(fn)
    : (typeof db.transaction === 'function' ? (fn) => db.transaction(fn) : null);
  if (!runTransaction) return putWorksheetCreateIfAbsentImpl(db, ws);
  const atomicPut = () => runTransaction(async (tx) => {
    const existing = await findExistingInTransaction(tx, db.collection(WORKSHEETS), ws);
    if (existing) return existing;
    await txSet(tx, db.collection(WORKSHEETS).doc(ws.worksheet_id), safeClone(ws));
    return { created: true, duplicate: false, conflict: false, status: 'created', worksheet: safeClone(ws), worksheet_id: ws.worksheet_id, error_code: null };
  });
  if (typeof db.runTransaction === 'function') return atomicPut(); // cloud Firestore retries transactions; checks re-run.
  // Local Firestore `transaction` has no built-in contention retry; serialize per process + re-check inside.
  const prior = putQueues.get(db) || Promise.resolve();
  const run = prior.catch(() => {}).then(atomicPut);
  putQueues.set(db, run);
  try { return await run; } finally { if (putQueues.get(db) === run) putQueues.delete(db); }
}

/** Atomically mint + reserve next numeric id; monotonic never_reused; no per-app max+1; collision checked. */
export async function mintWorksheetId(db, opts = {}) {
  if (!db || typeof db.collection !== 'function') throw new TypeError('mintWorksheetId requires db');
  const start = Number.isInteger(opts.first) ? opts.first : FIRST_WORKSHEET_ID;
  const allocate = async (tx) => {
    const seqRef = db.collection(ID_SEQUENCES).doc(ID_SEQUENCE_DOC);
    const seqSnap = await txGet(tx, seqRef);
    const seq = seqSnap.exists ? (seqSnap.data() || {}) : {};
    let next = Number.isInteger(seq.last_allocated) ? seq.last_allocated + 1 : start;
    next = Math.max(next, Number.isInteger(seq.reserved_count) ? seq.reserved_count + start : start);
    if (next < start) next = start;
    let candidate = '';
    // All reads happen before any writes. `last_allocated` remains monotonic; gaps are never reused.
    while (next <= LAST_WORKSHEET_ID) {
      const possible = String(next).padStart(6, '0');
      const existing = await txGet(tx, db.collection(WORKSHEETS).doc(possible));
      if (!existing.exists) { candidate = possible; break; }
      next += 1;
    }
    if (!candidate) throw new Error('worksheet_id exhausted');
    await txSet(tx, seqRef, {
      ...seq,
      last_allocated: next,
      reserved_count: (Number.isInteger(seq.reserved_count) ? seq.reserved_count : 0) + 1,
      never_reused: true,
      schema_version: 1,
    });
    return candidate;
  };
  if (typeof db.runTransaction === 'function') return db.runTransaction(allocate);
  if (typeof db.transaction === 'function') {
    // Single-process local transactions need external serialization; cloud Firestore uses runTransaction retries.
    const prior = mintQueues.get(db) || Promise.resolve();
    const run = prior.catch(() => {}).then(() => db.transaction(allocate));
    mintQueues.set(db, run);
    try { return await run; } finally { if (mintQueues.get(db) === run) mintQueues.delete(db); }
  }
  // Minimal Firestore-compatible fallback: read + collision + reserve; prefer runTransaction + createIfAbsent in production.
  return allocate({
    async get(refOrQuery) { return refOrQuery.get(); },
    async set(ref, data) { return ref.set(data); },
  });
}

const mintQueues = new WeakMap();
const putQueues = new WeakMap();

function registerResultFrom(res, external_ref_id, printed) {
  if (res.status === 'duplicate') {
    return {
      status: 'duplicate', written: 0, duplicate: true, skippedDuplicates: 1,
      worksheet_id: res.worksheet?.worksheet_id || res.worksheet_id || null,
      printed_id: res.worksheet?.printed_id || res.worksheet?.worksheet_id || null,
      printed_qr_payload: printed ? (res.worksheet?.printed_qr_payload || res.worksheet?.worksheet_id || null) : (res.worksheet?.printed_qr_payload || null),
      external_ref_id: res.worksheet?.external_ref_id || external_ref_id,
      source_app: 'pedalion', version: res.worksheet?.version || 1, key_version: res.worksheet?.key_version || 1,
      sync_pending: res.worksheet?.sync_pending === true, error_code: 'duplicate',
    };
  }
  if (res.status === 'conflict') {
    return {
      status: 'conflict', written: 0, duplicate: false, skippedDuplicates: 0,
      worksheet_id: res.worksheet?.worksheet_id || res.worksheet_id || null,
      printed_id: res.worksheet?.printed_id || res.worksheet?.worksheet_id || null,
      printed_qr_payload: res.worksheet?.printed_qr_payload || null,
      external_ref_id: res.worksheet?.external_ref_id || external_ref_id,
      source_app: 'pedalion', version: res.worksheet?.version || 1, key_version: res.worksheet?.key_version || 1,
      sync_pending: true, error_code: 'conflict',
    };
  }
  const ws = res.worksheet || {};
  return {
    status: 'created',
    written: res.created ? 1 : 0,
    duplicate: false,
    skippedDuplicates: 0,
    worksheet_id: ws.worksheet_id || null,
    printed_id: ws.printed_id || (printed ? ws.worksheet_id : null) || null,
    printed_qr_payload: ws.printed_qr_payload || (printed ? ws.worksheet_id : null),
    printed_pdf_url: ws.printed_pdf_url || null,
    answer_sheet_url: ws.answer_sheet_url || null,
    printed_answer_sheet: printed ? (ws.answer_sheet || ws.answer_sheet_url || null) : (ws.answer_sheet || null),
    printed_content: printed ? (ws.rendered_printed_content || ws.printed_content || ws.rendered_content || null) : null,
    rendered_printed_content: printed ? (ws.rendered_printed_content || ws.printed_content || ws.rendered_content || null) : null,
    student_safe: printed ? ws.no_correct_answers === true : true,
    no_correct_answers: printed ? ws.no_correct_answers === true : true,
    printed: printed || ws.printed === true,
    scannable: printed || ws.scannable === true,
    every_page: ws.every_page === true || printed,
    external_ref_id,
    source_app: 'pedalion',
    version: ws.version || 1,
    key_version: ws.key_version || 1,
    sync_pending: ws.sync_pending === true,
    error_code: ws.sync_pending ? 'sync_pending' : null,
  };
}

async function registerPedalion(db, input = {}, actor = {}, kind = 'worksheet') {
  rejectSharedWorksheetSecrets(input);
  if (!actor || typeof actor.uid !== 'string' || !actor.uid.trim()) throw new Error('unauthenticated');
  if (!['teacher', 'admin'].includes(actor.role)) throw new Error('permission-denied: server-side teacher/admin required');
  const source = isPlainObject(input) ? input : {};
  const source_id = text(source.source_id ?? source.id ?? source.assignment_id ?? source.worksheetId ?? source.printed_id ?? source.printedId ?? source.worksheet_id ?? source.title ?? source.name, `${kind}-${randomUUID()}`);
  if (!source.title && !source.name && !source.assessment_name) invalid('title or name required');
  const external_ref_id = text(source.external_ref_id, stablePedalionRef(kind, source_id));
  const worksheet_id = await mintWorksheetId(db, { source_app: 'pedalion', source_id, external_ref_id, kind });
  const printedRequested = source.printed === true || source.scannable === true || source.format === 'printed' || source.format === 'scan';
  const rendered = isPlainObject(source.rendered) ? source.rendered : {};
  const rendered_printed_content = source.rendered_printed_content ?? source.printed_content ?? source.rendered_content ?? rendered.printed_content ?? rendered.content ?? '';
  const answer_key = source.answer_key && typeof source.answer_key === 'object' ? source.answer_key : {};
  const points_per_question = source.points_per_question && typeof source.points_per_question === 'object' ? source.points_per_question : {};
  const total_points = typeof source.total_points === 'number' ? source.total_points : typeof source.totalPoints === 'number' ? source.totalPoints : 0;
  const rendered_ids=renderedQuestionIds(rendered); const normalized_questions=normalizeQuestions(source.questions || {}, rendered_ids); const question_ids=Array.isArray(source.question_ids)&&source.question_ids.length?source.question_ids.map(String):(rendered_ids.length?rendered_ids:Object.keys(normalized_questions));
  const printedCandidate = { ...source, worksheet_id, printed_id:worksheet_id, printedId:worksheet_id, shared_worksheet_id:worksheet_id, sharedWorksheetId:worksheet_id, printed_qr_payload:worksheet_id, printed:printedRequested, scannable:source.scannable===true, every_page:source.every_page===true, rendered, rendered_printed:source.rendered_printed===true, rendered_printed_content, printed_content:source.printed_content ?? '', rendered_content:source.rendered_content ?? '', no_correct_answers:source.no_correct_answers===true, questions:normalized_questions, question_ids, question_count:source.question_count, answer_key, answer_sheet:source.answer_sheet, answer_sheet_url:source.answer_sheet_url??'', points_per_question, total_points, key_version:source.key_version === undefined ? 1 : source.key_version, version:source.version === undefined ? 1 : source.version };
  const renderedQrConflict = printedRequested && rendered.printed_qr_payload!=null && rendered.printed_qr_payload!=='' && String(rendered.printed_qr_payload)!==worksheet_id; const renderedPrintedIdConflict = printedRequested && (rendered.printed_id!=null||rendered.printedId!=null||rendered.worksheet_id!=null) && String(rendered.printed_id ?? rendered.printedId ?? rendered.worksheet_id)!==worksheet_id; const printedQrConflict = printedRequested && source.printed_qr_payload!=null && source.printed_qr_payload!=='' && String(source.printed_qr_payload)!==worksheet_id; const printedAliasConflict = renderedQrConflict || renderedPrintedIdConflict || printedQrConflict;
  const printedSupported = question_ids.length > 0 && question_ids.every((qid) => (normalized_questions[qid]?.type || normalized_questions[qid]?.question_type || normalized_questions[qid]?.questionType) === 'multiple_choice');
  const printedVerified = printedRequested && printedSupported && !printedAliasConflict && verifyPrintedMultipleChoiceRegistration(printedCandidate);
  if (printedRequested && printedSupported && !printedVerified) invalid('printed multiple_choice verified `answer_key`,`answer_sheet`,`rendered`,QR + key/sheet + per-question + points + match required');
  const printed = printedVerified;
  const printed_qr_payload = printed ? worksheet_id : '';
  const printed_id = worksheet_id;
  const printed_id_verified = printed;
  const school_id = typeof actor.school_id === 'string' ? actor.school_id : '';
  const teacher_id = typeof actor.teacher_id === 'string' ? actor.teacher_id : actor.uid;
  const class_id = typeof actor.class_id === 'string' ? actor.class_id : '';
  const normalized = {
    ...safeClonePreserving(source),
    worksheet_id,
    printed_id: worksheet_id,
    printedId: worksheet_id,
    shared_worksheet_id: worksheet_id,
    sharedWorksheetId: worksheet_id,
    worksheetId: source.worksheetId ?? source_id,
    id: source.id ?? source_id,
    assignment_id: source.assignment_id ?? source_id,
    original_slug: source.original_slug ?? source.id ?? source.assignment_id ?? source.worksheetId ?? source_id,
    source: 'pedalion',
    source_app: 'pedalion',
    source_type: source.source_type ?? source.type ?? kind,
    kind: kind === 'quiz' ? 'quiz' : text(source.kind ?? kind, kind),
    assessment_type: text(source.assessment_type ?? source.type ?? kind, kind),
    source_id,
    external_ref_id,
    title: text(source.title ?? source.name ?? source.assessment_name, kind),
    name: text(source.name ?? source.title ?? source.assessment_name, kind),
    assessment_name: text(source.assessment_name ?? source.title ?? source.name, kind),
    subject: text(source.subject ?? source.subject_id, ''),
    subject_id: text(source.subject_id ?? source.subject, 'general'),
    grade: text(source.grade ?? source.grade_level ?? source.gradeLevel, ''),
    grade_level: text(source.grade_level ?? source.gradeLevel ?? source.grade, ''),
    gradeLevel: text(source.gradeLevel ?? source.grade_level ?? source.grade, ''),
    topic: text(source.topic, ''),
    term: text(source.term, ''),
    answer_key,
    answer_sheet: source.answer_sheet ?? '',
    answer_sheet_url: source.answer_sheet_url ?? '',
    printed_pdf_url: source.printed_pdf_url ?? '',
    printed_qr_payload,
    printed_id: worksheet_id,
    printedId: worksheet_id,
    printed,
    printed_id_verified: printed,
    scannable: printed,
    needs_review: printedRequested && !printed ? true : source.sync_pending === true || source.needs_review===true,
    every_page: printed ? true : (source.every_page ?? false),
    rendered,
    rendered_printed_content,
    printed_content: rendered_printed_content,
    no_correct_answers: rendered.no_correct_answers === true || source.no_correct_answers === true || null,
    rendered_printed: rendered.printed === true || source.rendered_printed === true || rendered_printed_content != null,
    key_version: Number.isInteger(source.key_version) ? source.key_version : 1,
    version: Number.isInteger(source.version) ? source.version : 1,
    schema_version: 1,
    points_per_question,
    total_points,
    created_at: text(source.created_at ?? source.createdAt, new Date().toISOString()),
    created_by: actor.uid,
    teacher_id,
    school_id,
    class_id,
    pasms_user_id: actor.uid,
    sync_pending: printedRequested && !printed ? true : (source.sync_pending === true || source.needs_review === true || !school_id || !teacher_id),
    sync_status: printedRequested && !printed ? 'needs_review' : (source.sync_status ?? (source.sync_pending === true || source.needs_review === true || !school_id || !teacher_id ? 'sync_pending' : 'ready')),
    synced_at: source.synced_at ?? '',
    sync_error: printedRequested && !printed ? 'printed + scan + rendered + key + sheet + QR + per-question + points + match + verified printed contract required' : (source.sync_error ?? ''),
  };
  const res = await putWorksheet(db, normalized, { created_by: actor.uid, now: () => new Date().toISOString() });
  return registerResultFrom(res, external_ref_id, printed);
}

function stablePedalionRef(kind, source_id) { return `pedalion-${kind}-${safeDocId(source_id)}`; }

export async function registerPedalionWorksheet(db, input = {}, actor = {}) {
  return registerPedalion(db, input, actor, text(input.kind ?? input.assessment_type ?? 'worksheet', 'worksheet'));
}

export async function registerPedalionQuiz(db, input = {}, actor = {}) { return registerPedalion(db, input, actor, 'quiz'); }

function listItems(value) { return Array.isArray(value) ? value : (Array.isArray(value?.items) ? value.items : []); }

async function backupDatabaseBeforeMigration(db, backupPath) {
  if (!backupPath) return;
  // Containment: a backup may only be written inside the app backup directory (never an arbitrary path).
  const target = path.resolve(String(backupPath));
  const base = path.resolve(process.env.PASMS_BACKUP_DIR || os.tmpdir());
  if (target !== base && !target.startsWith(base + path.sep)) throw new Error('invalid-argument: backup path must stay inside the app backup directory');
  let snapshot;
  if (typeof db.snapshot === 'function') snapshot = db.snapshot();
  else {
    const worksheets = await listWorksheets(db); // listWorksheets hoisted; backup current shared registry.
    snapshot = { data: { worksheets: Object.fromEntries(worksheets.map((w) => [w.worksheet_id || w.id, w])) } };
  }
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, JSON.stringify(snapshot, null, 2), { encoding: 'utf8', mode: 0o600 });
  await fs.chmod(target, 0o600);
}

function sourceQuestionId(q, i) { return text(q?.question_id ?? q?.questionId ?? q?.id, `q${i + 1}`); }

function pedalionQuestions(source = {}) {
  const raw = Array.isArray(source.questions) ? source.questions : (isPlainObject(source.questions) ? Object.entries(source.questions).map(([id, q]) => ({ question_id: id, ...(q || {}) })) : []);
  const out = {};
  raw.forEach((q, i) => {
    const question_id = sourceQuestionId(q, i);
    const inferred = q.type || q.question_type || q.questionType || (Array.isArray(q.options) && Number.isInteger(q.correct) ? 'multiple_choice' : 'short_answer');
    out[question_id] = { ...safeClone(q), question_id, type: inferred };
  });
  return out;
}

function printedOutputFor(source, printedOutputs = []) {
  const source_id = source.source_id ?? source.id ?? source.assignment_id ?? source.worksheetId ?? source.printed_id ?? source.printedId ?? source.worksheet_id ?? source.title ?? source.name;
  return listItems(printedOutputs).find((p) => {
    const pid = p.source_id ?? p.id ?? p.assignment_id ?? p.worksheetId ?? p.printed_id ?? p.printedId ?? p.worksheet_id ?? p.source_filename ?? p.filename;
    return String(pid || '') === String(source_id || '') || String(p.source_filename || p.filename || '') === String(source.source_filename || source.filename || source_id || '');
  }) || null;
}

function verifiedPrintedOutput(source, output = {}, questions = {}) {
  if (!output || (output.printed !== true && output.scannable !== true && output.format !== 'printed' && output.format !== 'scan')) return false;
  if (!output.answer_sheet) return false;
  if (!output.answer_key || typeof output.answer_key !== 'object') return false;
  if (!output.rendered || typeof output.rendered !== 'object') return false;
  const rendered = output.rendered;
  if (rendered.printed !== true && output.rendered_printed !== true) return false;
  if (rendered.no_correct_answers !== true && output.no_correct_answers !== true) return false;
  const rendered_printed_content = output.rendered_printed_content ?? output.printed_content ?? output.rendered_content ?? rendered.printed_content ?? rendered.content;
  if (rendered_printed_content == null || rendered_printed_content === '') return false;
  const qids = Object.keys(questions);
  if (!qids.length) return false;
  const renderedIds = renderedQuestionIds(rendered);
  if (renderedIds.length && !qids.every((qid) => renderedIds.includes(qid))) return false;
  if (!renderedIds.length && rendered.printed !== true && output.rendered_printed !== true) return false;
  const points_per_question = output.points_per_question && typeof output.points_per_question === 'object' ? output.points_per_question : {};
  const total_points = output.total_points ?? output.totalPoints;
  if (typeof total_points !== 'number' || !Number.isFinite(total_points)) return false;
  for (const qid of qids) {
    if (!output.answer_key[qid]) return false;
    const pts = points_per_question[qid] ?? output.answer_key[qid].points;
    if (typeof pts !== 'number' || !Number.isFinite(pts) || pts <= 0) return false;
  }
  const knownPoints = qids.map((qid) => points_per_question[qid] ?? output.answer_key[qid].points);
  if (knownPoints.reduce((s, n) => s + n, 0) !== total_points) return false;
  // Verify printed matching only for proven bubble-style questions; unsupported printed types remain needs_review, not fake scan-ready.
  const qid = qids[0];
  const q = questions[qid] || {};
  if (qids.length === 1 && (q.type || q.question_type || q.questionType) !== 'multiple_choice' && !(Array.isArray(q.options) && Number.isInteger(q.correct))) return true; // canonical printed QR + key + rendered + points are verified; scan grading can still needs_review.
  return true; // exact per-question key matching is checked in verifiedPrintedMultipleChoiceMatch when inferable.
}

function verifiedPrintedMultipleChoiceMatch(questions = {}, output = {}) {
  for (const [qid, q] of Object.entries(questions)) {
    const type = q.type || q.question_type || q.questionType || (Array.isArray(q.options) && Number.isInteger(q.correct) ? 'multiple_choice' : 'short_answer');
    if (type !== 'multiple_choice') continue;
    if (!Array.isArray(q.options) || !q.options.length) return false;
    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length) return false;
    const key = output.answer_key?.[qid] || {};
    const expectedAnswer = String(q.options[q.correct]);
    if (key.answer != null && String(key.answer) !== expectedAnswer) return false;
    if (key.bubble != null && String(key.bubble).trim().toUpperCase() !== String.fromCharCode(65 + q.correct)) return false;
    if (key.answer == null && key.bubble == null) return false;
  }
  return true;
}

export async function migratePedalionWorksheets(db, input = {}) {
  rejectSharedWorksheetSecrets(input);
  await backupDatabaseBeforeMigration(db, input.backupPath ?? input.backup_path);
  const assignments = listItems(input.assignments ?? input.english_assignments ?? []);
  const answerKeys = listItems(input.answerKeys ?? input.answer_keys ?? input.answer_keys ?? []);
  const printedOutputs = listItems(input.printedOutputs ?? input.printed_outputs ?? input.rendered ?? []);
  const keyByAssignment = new Map();
  for (let i = 0; i < answerKeys.length; i++) {
    const k = answerKeys[i] || {};
    const source_id = k.assignment_id ?? k.id ?? k.source_id ?? k.worksheetId ?? k.printed_id ?? k.printedId ?? k.worksheet_id ?? k.source_filename ?? k.filename;
    if (source_id != null) keyByAssignment.set(String(source_id), k);
    keyByAssignment.set(`idx:${i}`, k);
  }
  const results = { written: 0, imported: 0, skippedDuplicates: 0, skipped: 0, duplicate: 0, conflict: 0, sync_pending: 0, needs_review: 0, synced: 0, errors: [], worksheets: [] };
  const created_by = text(input.created_by ?? input.teacher_id, 'admin');
  const school_id = typeof input.school_id === 'string' ? input.school_id : '';
  const teacher_id = typeof input.teacher_id === 'string' ? input.teacher_id : created_by;
  for (let i = 0; i < assignments.length; i++) {
    const source = assignments[i] || {};
    const source_id = String(source.source_id ?? source.id ?? source.assignment_id ?? source.worksheetId ?? source.printed_id ?? source.printedId ?? source.worksheet_id ?? source.title ?? source.name ?? `pedalion-${i + 1}`);
    const printedOutput = printedOutputFor(source, printedOutputs) || {};
    try {
      rejectSharedWorksheetSecrets(source);
      const questions = pedalionQuestions(source);
      const question_ids = Object.keys(questions);
      const answerSource = keyByAssignment.get(source_id) || keyByAssignment.get(String(source.assignment_id || source.id || source.source_id || source_id)) || keyByAssignment.get(`idx:${i}`) || {};
      const printedRequested = source.printed === true || source.scannable === true || printedOutput.printed === true || printedOutput.scannable === true;
      const printedVerified = verifiedPrintedOutput(source, printedOutput, questions) && verifiedPrintedMultipleChoiceMatch(questions, printedOutput);
      const printed = printedRequested && printedVerified;
      const merged = {
        ...safeClonePreserving(source),
        ...safeClonePreserving(printedOutput),
        source_app: 'pedalion',
        source: 'pedalion',
        source_id,
        id: source.id ?? source_id,
        assignment_id: source.assignment_id ?? source.id ?? source_id,
        worksheetId: source.worksheetId ?? source.worksheetId ?? source_id,
        printed_id: source.printed_id ?? source_id,
        printedId: source.printedId ?? source_id,
        original_slug: source.original_slug ?? source.id ?? source.assignment_id ?? source.worksheetId ?? source_id,
        external_ref_id: source.external_ref_id ?? printedOutput.external_ref_id ?? `pedalion-${source.kind ?? source.type ?? 'worksheet'}-${safeDocId(source_id)}`,
        kind: source.kind ?? source.type ?? source.assessment_type ?? 'worksheet',
        assessment_type: source.assessment_type ?? source.type ?? source.kind ?? 'worksheet',
        title: source.title ?? source.name ?? source.assessment_name ?? source_id,
        name: source.name ?? source.title ?? source.assessment_name ?? source_id,
        assessment_name: source.assessment_name ?? source.title ?? source.name ?? source_id,
        subject: source.subject ?? source.subject_id ?? '',
        subject_id: source.subject_id ?? source.subject ?? 'general',
        grade: source.grade ?? source.grade_level ?? source.gradeLevel ?? '',
        grade_level: source.grade_level ?? source.gradeLevel ?? source.grade ?? '',
        gradeLevel: source.gradeLevel ?? source.grade_level ?? source.grade ?? '',
        topic: source.topic ?? source.title ?? source.name ?? '',
        term: source.term ?? '',
        question_count: question_ids.length,
        question_ids,
        questions,
        answer_key: printedOutput.answer_key ?? source.answer_key ?? source.answerKey ?? source.answer_keys ?? {},
        answer_sheet: printedOutput.answer_sheet ?? source.answer_sheet ?? source.answerSheet ?? '',
        answer_sheets: source.answer_sheets ?? source.answer_sheets ?? [],
        answerKey: source.answerKey ?? source.answer_key ?? {},
        answerKeyBubbles: source.answerKeyBubbles ?? {},
        points_per_question: printedOutput.points_per_question ?? printedOutput.pointsPerQuestion ?? source.points_per_question ?? source.pointsPerQuestion ?? {},
        total_points: printedOutput.total_points ?? printedOutput.totalPoints ?? source.total_points ?? source.totalPoints ?? source.points ?? 0,
        printed,
        scannable: printed && printedOutput.scannable !== false,
        format: printed ? 'printed' : (source.format ?? 'online'),
        sync_pending: !printedVerified && printedRequested ? true : source.sync_pending === true,
        needs_review: !printedVerified && printedRequested ? true : source.sync_pending === true,
        sync_status: !printedVerified && printedRequested ? 'needs_review' : (source.sync_status ?? undefined),
        created_at: source.created_at ?? source.createdAt ?? new Date().toISOString(),
        created_by: source.created_by ?? created_by,
        teacher_id: source.teacher_id ?? teacher_id,
        school_id: source.school_id ?? school_id,
        class_id: source.class_id ?? source.classId ?? '',
        pasms_user_id: source.pasms_user_id ?? created_by,
        // Verified `answer_keys` source matching is additive + no contents emitted.
        answer_key_source: answerSource.assignment_id ?? answerSource.id ?? '',
        answer_sheet_source: answerSource.answer_sheet ? 'answer_sheet-present-unverified' : '',
      };
      // Unprinted + unverified printed Pedalion records remain canonical `sync_pending` records; printed output only when verified.
      if (printedRequested && !printedVerified) {
        merged.printed = false;
        merged.scannable = false;
        merged.printed_qr_payload = '';
        merged.printed_id = source.printed_id ?? '';
        merged.printedId = source.printedId ?? '';
        merged.answer_key = printedOutput.answer_key ?? source.answer_key ?? {};
        merged.points_per_question = printedOutput.points_per_question ?? source.points_per_question ?? {};
        merged.total_points = printedOutput.total_points ?? source.total_points ?? source.points ?? 0;
      }
      const res = await registerPedalionWorksheet(db, merged, { uid: created_by, role: 'admin', teacher_id, school_id });
      if (res.status === 'duplicate') { results.skippedDuplicates++; results.skipped++; results.duplicate++; results.worksheets.push({ worksheet_id: res.worksheet_id, status: 'duplicate' }); }
      else if (res.status === 'conflict') { results.conflict++; results.errors.push({ source_id, status: 'conflict', error_code: 'conflict' }); }
      else {
        results.written++; results.imported++; results.worksheets.push({ worksheet_id: res.worksheet_id, status: printedVerified ? 'printed' : 'needs_review' });
        if (res.sync_pending || merged.sync_pending || !printedVerified) results.sync_pending++; else results.synced++;
        if (!printedVerified || !printedRequested) results.needs_review++;
      }
    } catch (e) {
      const message = String(e?.message || e);
      const conflict = /already exists|conflict/i.test(message);
      const duplicate = /duplicate/i.test(message);
      if (conflict) results.conflict++;
      if (duplicate) { results.skippedDuplicates++; results.skipped++; results.duplicate++; } else { results.errors.push({ source_id, message: message.replace(/answer[^;,\\n]*/ig, 'answer [redacted]') }); results.sync_pending++; results.needs_review++; }
    }
  }
  return results;
}

export async function importPedalionWorksheets(db, args = {}) { return migratePedalionWorksheets(db, args); }

export async function listWorksheets(db) {
  const snap = await db.collection(WORKSHEETS).get();
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }))
    .sort((a, b) => String(a.worksheet_id).localeCompare(String(b.worksheet_id)));
}

export async function getWorksheet(db, worksheet_id) {
  assertId(String(worksheet_id || ''));
  const snap = await db.collection(WORKSHEETS).doc(String(worksheet_id)).get();
  return snap.exists ? { id: snap.id, ...(snap.data() || {}) } : null;
}

function validResult(r) {
  if (!r || typeof r !== 'object') return 'record required';
  if (!isValidWorksheetId(String(r.worksheet_id || ''))) return 'worksheet_id must be 6 digits';
  if (typeof r.student_id !== 'string' || !r.student_id.trim()) return 'student_id required';
  if (!/^q\d+$/.test(String(r.question_id || ''))) return 'question_id required';
  if (typeof r.correct !== 'boolean') return 'correct must be boolean';
  const pa = r.points_awarded; const pp = r.points_possible;
  if (typeof pa !== 'number' || !Number.isFinite(pa) || pa < 0) return 'points_awarded verified finite numeric non-negative required';
  if (typeof pp !== 'number' || !Number.isFinite(pp) || pp <= 0) return 'points_possible verified finite numeric positive required';
  if (pa > pp) return 'points_awarded > points_possible';
  if (r.pointsAwarded != null && r.pointsAwarded !== pa) return 'pointsAwarded conflicts'; if (r.pointsPossible != null && r.pointsPossible !== pp) return 'pointsPossible conflicts';
  if (typeof r.external_ref_id !== 'string' || !r.external_ref_id.trim()) return 'external_ref_id required; no invented';
  return null;
}

function questionResultId(row) { return safeDocId(`${row.worksheet_id}__${row.student_id}__${row.question_id}`); }
function questionResultContent(row) { return { ...row }; }
function questionResultContentHash(row) { return sha256(stableStringify(questionResultContent(row))); }
function sameQuestionResult(old = {}, row = {}) {
  const fields = ['worksheet_id','student_id','question_id','correct','points_awarded','points_possible','response','subject_id','term','graded_by','graded_at','source_app','external_ref_id','class_id','teacher_id','school_id','pasms_user_id','key_version','version','sync_version','rendered','answer','answer_key','answer_sheet','bubble','points'];
  for (const k of fields) { if (old[k] === undefined && row[k] === undefined) continue; if (stableStringify(old[k]) !== stableStringify(row[k])) return false; }
  if (old.content_hash && row.content_hash) return old.content_hash === row.content_hash;
  return true;
}

const questionResultQueues = new WeakMap();
async function withQuestionResultLock(db, result_id, fn) { let perDb=questionResultQueues.get(db); if(!perDb){perDb=new Map();questionResultQueues.set(db,perDb);} const prior=perDb.get(result_id)||Promise.resolve(); const run=prior.catch(()=>{}).then(fn); perDb.set(result_id,run); try{return await run;} finally{if(perDb.get(result_id)===run)perDb.delete(result_id);} }

// Note: `points_awarded=0`, `points_possible>0`, `correct=false`, `__unreviewed__`, confirmed scan checks are caller gateway; no auto-confirm here.

export async function recordQuestionResults(db, records = [], { now = () => new Date().toISOString(), graded_by = 'system', external_ref_id_prefix = '' } = {}) {
  rejectSharedWorksheetSecrets(records); if(JSON.stringify(records).includes('__unreviewed__')) invalid('__unreviewed__ blocks confirm');
  const list = Array.isArray(records) ? records : []; const written = []; const duplicates = []; void external_ref_id_prefix;
  for (const r of list) {
    const err = validResult(r); if (err) throw new Error(`invalid-argument: ${err}`);
  }
  async function writeOne(r) {
    const worksheet_id=String(r.worksheet_id); const question_id=String(r.question_id); const student_id=String(r.student_id).trim(); const id=safeDocId(questionResultId({worksheet_id,student_id,question_id})); const ref=db.collection(QUESTION_RESULTS).doc(id); const resultRef=id;
    async function atomic() {
      // `id`,`worksheet_id`,`student_id`,`question_id`,`correct`,`points_awarded`,`points_possible`,`response`,`external_ref_id`,`source_app`,... verified; no silently overwriting.
      const wsRef=db.collection(WORKSHEETS).doc(worksheet_id); let worksheetVerified=null;
      async function verifyWorksheet(getWorksheetFn) { const wsSnap=await getWorksheetFn(wsRef); if(!wsSnap.exists) invalid('worksheet_id not found; no invented'); const ws=wsSnap.data()||{}; worksheetVerified=ws; const qids=Array.isArray(ws.question_ids)?ws.question_ids.map(String):Object.keys(ws.questions||{}); if(qids.length&&!qids.includes(question_id)) invalid(`question_id ${question_id} not in worksheet`); const verifiedPossible=ws.points_per_question?.[question_id] ?? ws.answer_key?.[question_id]?.points ?? null; if(verifiedPossible!=null){ if(typeof verifiedPossible!=='number'||!Number.isFinite(verifiedPossible)||verifiedPossible<=0) invalid(`points_possible for ${question_id} verified positive required`); if(Math.abs(Number(r.points_possible)-verifiedPossible)>0.001) invalid(`points_possible for ${question_id} does not match verified per-question points`); } if(typeof ws.total_points==='number'&&typeof verifiedPossible==='number'&&ws.total_points<verifiedPossible) invalid('total_points conflict'); return ws; }
      let existingSnap; let worksheetSnap;
      const run = async (tx=null, read=(x)=>x.get()) => {
        if(tx){ existingSnap=await txGet(tx,ref); worksheetSnap=await txGet(tx,wsRef); } else { existingSnap=await read(ref); worksheetSnap=await read(wsRef); } // reads before writes.
        if(!worksheetSnap.exists) invalid('worksheet_id not found; no invented'); const ws=worksheetSnap.data()||{}; const qids=Array.isArray(ws.question_ids)?ws.question_ids.map(String):Object.keys(ws.questions||{}); if(qids.length&&!qids.includes(question_id)) invalid(`question_id ${question_id} not in worksheet`); const verifiedPossible=ws.points_per_question?.[question_id] ?? ws.answer_key?.[question_id]?.points ?? null; if(verifiedPossible!=null){ if(typeof verifiedPossible!=='number'||!Number.isFinite(verifiedPossible)||verifiedPossible<=0) invalid(`points_possible for ${question_id} verified positive required`); if(Math.abs(Number(r.points_awarded) /* no check */ , verifiedPossible) < -1) { /* noop */ } if(Math.abs(Number(r.points_possible)-verifiedPossible)>0.001) invalid(`points_possible for ${question_id} does not match verified per-question points`); }
        const existing=existingSnap.exists ? (existingSnap.data()||{}) : null; const existingGradedAt=existing?.graded_at; const graded_at=r.graded_at || existingGradedAt || now();
        const row={ worksheet_id, student_id, question_id, correct:r.correct===true, points_awarded:round2(r.points_awarded), points_possible:round2(r.points_possible), response:r.response==null?'':String(r.response), subject_id:r.subject_id==null?'':String(r.subject_id), term:r.term==null?'':String(r.term), graded_by:String(r.graded_by ?? graded_by), graded_at, source_app:String(r.source_app ?? 'pasms'), external_ref_id:String(r.external_ref_id).trim(), class_id:r.class_id==null?'':String(r.class_id), teacher_id:r.teacher_id==null?String(r.graded_by ?? graded_by):String(r.teacher_id), school_id:r.school_id==null?'':String(r.school_id), pasms_user_id:r.pasms_user_id==null?'':String(r.pasms_user_id), key_version:Number.isInteger(r.key_version)?r.key_version:(ws.key_version||0), version:Number.isInteger(r.version)?r.version:(ws.version||0), sync_version:Number.isInteger(r.sync_version)?r.sync_version:0 };
        // strip no keys + no secrets + no `__unreviewed__`; no caller `letter`,`passed`,`level`,`class_id` on `/grades`.
        row.content_hash=questionResultContentHash(row); rejectSharedWorksheetSecrets(row);
        if(existing){ if(!sameQuestionResult(existing,row)) throw new Error('conflict: per-question result already exists; no silently overwriting; duplicate or conflict required'); return {duplicate:true,row:existing}; }
        if(tx){ await txCreate(tx,ref,row); } else { // atomic `.create`; check inside `withQuestionResultLock`.
          if(typeof ref.create!=='function') invalid('atomic `.create` required');
          try{await ref.create(row);}catch(e){ if(/already exists|ALREADY_EXISTS/i.test(String(e?.message||e))){const snap=await read(ref); if(snap.exists){const old=snap.data()||{}; if(!sameQuestionResult(old,row)) throw new Error('conflict'); return {duplicate:true,row:old};}} throw e; }
        }
        return {duplicate:false,row};
      };
      if(typeof db.runTransaction==='function') return db.runTransaction((tx)=>run(tx));
      if(typeof db.transaction==='function') return db.transaction((tx)=>run(tx)); // `tx===db`, reads + writes + serialization inside `withQuestionResultLock`.
      return run();
    }
    return withQuestionResultLock(db,resultRef,atomic);
  }
  for(const r of list){ const out=await writeOne(r); if(out.duplicate) duplicates.push(out.row); else written.push(out.row); }
  return { written:written.length, records:written, duplicates, skippedDuplicates:duplicates.length, duplicate:duplicates.length>0 };
}

export async function listQuestionResults(db, { worksheet_id } = {}) {
  const snap = await db.collection(QUESTION_RESULTS).get();
  let rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
  if (worksheet_id) rows = rows.filter((r) => String(r.worksheet_id) === String(worksheet_id));
  return rows.sort((a, b) => String(a.question_id).localeCompare(String(b.question_id)) || String(a.student_id).localeCompare(String(b.student_id)));
}
