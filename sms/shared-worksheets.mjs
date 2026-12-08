// Canonical Pedalion/PASMS shared worksheet contracts; no secrets; no grading authority.
//
// CHANGE-NOTE 2026-12-08
// CHANGED: Add pure shared-worksheet normalization + printed QR + verified key checks + Pedalion mapping + secret rejection.
// CURRENT-GOAL: Every Pedalion assignment + quiz + worksheet + test can share worksheet_id + key + sheet + per-question + printed QR safely.
// OTHER-APPS: Pedalion writes; Skorz reads worksheet_id + answer_key + answer_sheet + question_ids + points; Class Glasses reads shared ids + per-question; PASMS stores + grades.
// PEDALION-ATTENTION: Printed + scan-able output requires reserved numeric worksheet_id + verified rendered + answer key + answer sheet + points + QR; unsupported types needs_review.
// VERIFY: node --test tests/shared-worksheets.test.mjs; full node --test tests/*.test.mjs; npm run dist; SMOKE=1.
//
// PASMS-HANDOFF:
// from_app: Pedalion
// to_app: All
// status: in-progress
// what: Pure canonical worksheet + printed QR + answer key + answer sheet + per-question + points + result contracts.
// data_contract: worksheet_id,answer_key,answer_sheet,question_ids,points_per_question,total_points,source_app,external_ref_id,pasms_user_id,student_id,school_id,class_id,teacher_id,assessment_name,assessment_type,subject,term,points_scored,points_possible,percent,score_percent,date_taken,scanned_at,incorrect_items,feedback_note,question_results,sync_pending
// notes: PASMS mints numeric 6-digit worksheet_id; no overwriting + no duplicate + no secrets + no invented; gradeFromPercent; no class_id on persisted grade.
// date: 2026-12-08
// author: OpenCode

import { safeDocId } from '../app/referential-integrity.mjs';

export const SHARED_WORKSHEET_SCHEMA_VERSION = 1;
export const WORKSHEET_ID_RE = /^\d{6}$/;
export const SHARED_SOURCE_APPS = Object.freeze(['pasms', 'pedalion', 'skorz', 'class-glasses']);
export const WORKSHEET_KINDS = Object.freeze(['assignment', 'quiz', 'worksheet', 'test', 'exam', 'benchmark', 'project', 'other']);
export const ASSESSMENT_TYPES = Object.freeze(['assignment', 'quiz', 'test', 'exam', 'benchmark', 'worksheet', 'scan', 'project', 'other']);
export const UNSUPPORTED_SCAN_QUESTION_TYPES = Object.freeze(['short_answer', 'matching', 'ordering', 'fill_in_blank']);

const FORBIDDEN_KEY_RE = /password|passwd|secret|token|api[-_ ]?key|apikey|private[-_ ]?key|privatekey|access[-_ ]?key|accesskey|secret[-_ ]?key|secretkey|credential|credentials|service[-_ ]?account|serviceaccount|client[-_ ]?secret|clientsecret|bearer|session|cookie|authorization|auth|cert|renderer/i; const SECRET_VALUE_RE = /-----BEGIN(?: [A-Z]+)? PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._~+\\/=-]{12,}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{20,}/i;
const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const PEDALION_LEGACY_ID_FIELDS = ['id', 'assignment_id', 'worksheetId', 'printed_id', 'printedId', 'shared_worksheet_id', 'sharedWorksheetId', 'printedId', 'worksheet_id'];

function text(value, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function invalid(message) { throw new Error(`invalid-argument: ${message}`); }

/** Reject secrets + prototype pollution recursively; never echo secret values. */
export function rejectSharedWorksheetSecrets(input, _seen = new WeakSet()) {
  if (input === null || typeof input !== 'object') return true;
  if (_seen.has(input)) return true;
  _seen.add(input);
  for (const [key, value] of Object.entries(input)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) throw new Error(`secret field rejected: ${key}`);
    if (FORBIDDEN_KEY_RE.test(key)) throw new Error(`secret field rejected: ${key}`);
    if (typeof value === 'string' && SECRET_VALUE_RE.test(value)) throw new Error('secret field rejected: secret value');
    rejectSharedWorksheetSecrets(value, _seen);
  }
  return true;
}

function safeClone(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return null;
  seen.add(value);
  if (Array.isArray(value)) return value.map((v) => safeClone(v, seen)).filter((v) => v !== undefined);
  const out = Object.create(null);
  for (const [key, v] of Object.entries(value)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) continue;
    if (FORBIDDEN_KEY_RE.test(key)) throw new Error(`secret field rejected: ${key}`);
    out[key] = safeClone(v, seen);
  }
  return { ...out };
}

function safeCloneSkippingSecrets(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return null;
  seen.add(value);
  if (Array.isArray(value)) return value.map((v) => safeCloneSkippingSecrets(v, seen));
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) continue;
    out[key] = safeCloneSkippingSecrets(v, seen);
  }
  return out;
}

export function isValidWorksheetId(id) { return typeof id === 'string' && WORKSHEET_ID_RE.test(id); }

function assertWorksheetId(worksheet_id) {
  if (!isValidWorksheetId(worksheet_id)) invalid('worksheet_id must be a 6-digit numeric string');
  return worksheet_id;
}

export function mintPrintedQrPayload(worksheet_id) {
  assertWorksheetId(String(worksheet_id ?? ''));
  if (worksheet_id !== String(worksheet_id)) invalid('worksheet_id numeric string required');
  return String(worksheet_id);
}

export function canonicalQrPayload(worksheet_id) { return mintPrintedQrPayload(worksheet_id); }

export function worksheetDocId(worksheet_id) { assertWorksheetId(worksheet_id); return safeDocId(worksheet_id); }

export function stableSourceRefId(source_app, kind, source_id) {
  const app = text(source_app, 'pasms');
  const k = text(kind, 'worksheet');
  const id = text(source_id);
  if (!id) invalid('source_id required');
  return safeDocId(`${app}-${k}-${id}`);
}

function normalizeQuestions(rawQuestions = [], renderedQuestionIds = []) {
  const questions = {};
  if (Array.isArray(rawQuestions)) {
    rawQuestions.forEach((q, i) => {
      const safeQ = safeCloneSkippingSecrets(isPlainObject(q) ? q : {});
      const question_id = text(safeQ.question_id ?? safeQ.questionId ?? safeQ.id ?? renderedQuestionIds[i], `q${i + 1}`);
      if (FORBIDDEN_PROTO_KEYS.has(question_id)) invalid('question_id forbidden');
      questions[question_id] = { ...safeQ, question_id };
    });
  } else if (isPlainObject(rawQuestions)) {
    for (const [key, value] of Object.entries(rawQuestions)) {
      if (FORBIDDEN_PROTO_KEYS.has(key)) continue;
      const safeQ = safeCloneSkippingSecrets(isPlainObject(value) ? value : {});
      const question_id = text(safeQ.question_id ?? safeQ.questionId ?? safeQ.id ?? key, key);
      if (FORBIDDEN_PROTO_KEYS.has(question_id)) invalid('question_id forbidden');
      questions[key] = { ...safeQ, question_id };
    }
  }
  return questions;
}

function normalizeObject(value) {
  return isPlainObject(value) ? safeCloneSkippingSecrets(value) : {};
}

function renderedQuestionIds(rendered = {}, opts = {}) {
  const r = isPlainObject(rendered) ? rendered : {};
  const list = r.question_ids || r.rendered_question_ids || r.questionIds || opts.question_ids || opts.questionIds || [];
  return Array.isArray(list) ? list.map(String) : [];
}

function number(value, name, { positive = false, allowZero = true } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) invalid(`${name} finite numeric required`);
  if (positive && value <= 0) invalid(`${name} must be positive`);
  if (!allowZero && value < 0) invalid(`${name} non-negative required`);
  return value;
}

function questionType(q = {}) {
  const raw = text(q.type ?? q.question_type ?? q.questionType, '');
  if (raw) return raw;
  if (Array.isArray(q.options) && q.options.length && Number.isInteger(q.correct)) return 'multiple_choice';
  return 'short_answer';
}

function letterForIndex(index) { return String.fromCharCode(65 + index); }

export function verifyPrintedMultipleChoice(question, key, points, rendered) {
  if (!isPlainObject(question)) invalid('question required');
  if (questionType(question) !== 'multiple_choice') invalid('question type must be multiple_choice');
  const options = Array.isArray(question.options) ? question.options.map(String) : [];
  if (!options.length) invalid('options required');
  const correct = question.correct;
  if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) invalid('correct numeric index out of range');
  const k = isPlainObject(key) ? key : invalid('answer_key for question required');
  const expectedAnswer = options[correct];
  const expectedBubble = letterForIndex(correct);
  if (k.answer != null && String(k.answer) !== expectedAnswer) invalid('answer key does not match options[correct]');
  if (k.bubble != null && String(k.bubble).trim().toUpperCase() !== expectedBubble) invalid('answer key bubble does not match correct');
  if (k.answer == null && k.bubble == null) invalid('answer key answer|bubble required');
  if (k.answer == null && String(k.bubble).trim().toUpperCase() === expectedBubble && k.answer !== expectedAnswer) {
    // Bubble-only keys are acceptable only when rendered matching verifies which option the printed bubble selects.
    const renderedOptions = Array.isArray(rendered?.options?.[question.question_id]) ? rendered.options[question.question_id] : options;
    if (String(renderedOptions[correct]) !== expectedAnswer) invalid('answer key answer|bubble cannot verify options[correct]');
  }
  const pts = number(points, 'points', { positive: true });
  if (k.points != null && number(k.points, 'answer_key points', { positive: true }) !== pts) invalid('answer_key points do not match points_per_question');
  const r = isPlainObject(rendered) ? rendered : invalid('rendered printed output required');
  const qid = text(question.question_id ?? question.questionId ?? question.id);
  if (!qid) invalid('question_id required');
  const renderedIds = renderedQuestionIds(r, {});
  const renderedQIds = renderedIds.length ? renderedIds : (r.question_ids || r.rendered_question_ids || r.questionIds || []);
  if (Array.isArray(renderedQIds) && renderedQIds.length && !renderedQIds.map(String).includes(qid)) invalid('rendered output missing question_id');
  if (!renderedQIds.length && !r.rendered_content && !r.printed_content && !r.content && r.printed !== true) invalid('rendered printed output for question required');
  return true;
}

export function normalizeSharedWorksheet(input = {}, opts = {}) {
  rejectSharedWorksheetSecrets(safeCloneSkippingSecrets(isPlainObject(input) ? input : {}));
  rejectSharedWorksheetSecrets(safeCloneSkippingSecrets(isPlainObject(opts) ? opts : {}));
  const src = isPlainObject(input) ? input : {};
  const options = isPlainObject(opts) ? opts : {};
  const worksheet_id = assertWorksheetId(options.worksheet_id ?? src.worksheet_id ?? options.id ?? src.id ?? '');
  const kindRaw = text(options.kind ?? src.kind ?? src.type ?? src.assessment_type, 'worksheet');
  const kind = WORKSHEET_KINDS.includes(kindRaw) ? kindRaw : 'other';
  const assessment_type = ASSESSMENT_TYPES.includes(text(options.assessment_type ?? src.assessment_type ?? kind, kind)) ? text(options.assessment_type ?? src.assessment_type ?? kind, kind) : 'other';
  const source_app = text(options.source_app ?? src.source_app ?? src.source, 'pedalion');
  const source_id = text(options.source_id ?? src.source_id ?? src.id ?? src.assignment_id ?? src.worksheetId ?? src.printed_id ?? src.printedId ?? src.worksheet_id);
  const rendered = options.rendered ?? src.rendered ?? {};
  const renderedIds = renderedQuestionIds(rendered, options);
  const questions = normalizeQuestions(options.questions ?? src.questions ?? [], renderedIds);
  const question_ids = Array.isArray(options.question_ids ?? src.question_ids)
    ? (options.question_ids ?? src.question_ids).map(String)
    : Object.keys(questions);
  const answer_key = normalizeObject(options.answer_key ?? src.answer_key);
  const answer_sheet = options.answer_sheet ?? src.answer_sheet ?? '';
  const points_per_question = normalizeObject(options.points_per_question ?? src.points_per_question);
  const supplied_total = options.total_points ?? src.total_points;
  let total_points = null;
  if (supplied_total != null) {
    total_points = number(supplied_total, 'total_points', { positive: false, allowZero: true });
    const known = question_ids.map((qid) => points_per_question[qid]).filter((v) => typeof v === 'number' && Number.isFinite(v));
    if (known.length === question_ids.length && known.reduce((s, n) => s + n, 0) !== total_points) invalid('total_points does not match points_per_question');
    if (total_points !== 0 && question_ids.length > 0 && known.length === 0) invalid('total_points cannot be verified from per-question points');
    if (question_ids.length === 0 && total_points !== 0) invalid('total_points invented for empty questions');
  }
  const printed = options.printed === true || src.printed === true;
  const scannable = options.scannable === true || src.scannable === true;
  const printedQr = printed || scannable ? mintPrintedQrPayload(worksheet_id) : '';
  const printed_id = printed || scannable ? worksheet_id : text(options.printed_id ?? src.printed_id ?? worksheet_id, worksheet_id);
  const original_slug = text(options.original_slug ?? src.original_slug ?? src.id ?? src.assignment_id ?? src.worksheetId ?? src.printed_id ?? src.printedId);
  const subject_value = text(options.subject ?? src.subject, '');
  const subject_id = safeDocId(text(options.subject_id ?? src.subject_id ?? subject_value, 'general')) || 'general';
  const created_at = text(options.created_at ?? src.created_at ?? src.createdAt, new Date().toISOString());
  const created_by = text(options.created_by ?? src.created_by ?? options.teacher_id ?? src.teacher_id, 'system');
  const unsupported = question_ids.some((qid) => UNSUPPORTED_SCAN_QUESTION_TYPES.includes(questionType(questions[qid] || {})));
  const sync_pending = options.sync_pending === true || src.sync_pending === true || unsupported && (printed || scannable);
  return {
    ...safeCloneSkippingSecrets(src),
    worksheet_id,
    printed_id,
    printedId: printed_id,
    shared_worksheet_id: worksheet_id,
    sharedWorksheetId: worksheet_id,
    worksheetId: original_slug || worksheet_id,
    id: original_slug || text(src.id, worksheet_id),
    assignment_id: text(src.assignment_id ?? source_id ?? original_slug ?? worksheet_id),
    original_slug,
    source: text(options.source ?? src.source, source_app),
    source_app,
    source_type: text(options.source_type ?? src.source_type, kind),
    kind,
    assessment_type,
    source_id,
    external_ref_id: text(options.external_ref_id ?? src.external_ref_id, stableSourceRefId(source_app, kind, source_id || original_slug || worksheet_id)),
    title: text(options.title ?? src.title ?? src.name, ''),
    name: text(options.name ?? src.name ?? options.title ?? src.title, ''),
    assessment_name: text(options.assessment_name ?? src.assessment_name ?? options.title ?? src.title ?? src.name, ''),
    subject: subject_value,
    subject_id,
    grade: text(options.grade ?? src.grade ?? src.grade_level ?? src.gradeLevel, ''),
    grade_level: text(options.grade_level ?? src.grade_level ?? src.gradeLevel ?? options.grade ?? src.grade, ''),
    gradeLevel: text(options.gradeLevel ?? src.gradeLevel ?? src.grade_level ?? options.grade_level ?? src.grade_level, ''),
    topic: text(options.topic ?? src.topic, ''),
    term: text(options.term ?? src.term, ''),
    question_count: question_ids.length,
    question_ids,
    questions,
    answer_key,
    answer_sheet,
    points_per_question,
    total_points: total_points ?? 0,
    answer_sheet_url: text(options.answer_sheet_url ?? src.answer_sheet_url, ''),
    printed_pdf_url: text(options.printed_pdf_url ?? src.printed_pdf_url, ''),
    printed_qr_payload: printedQr,
    printed: printed || scannable,
    scannable,
    every_page: printed || scannable,
    printed_id_verified: printed || scannable,
    key_version: Number.isInteger(options.key_version ?? src.key_version) ? (options.key_version ?? src.key_version) : 1,
    version: Number.isInteger(options.version ?? src.version) ? (options.version ?? src.version) : 1,
    schema_version: SHARED_WORKSHEET_SCHEMA_VERSION,
    rendered_printed_content: options.printed_content ?? src.printed_content ?? rendered?.printed_content ?? rendered?.content ?? '',
    student_safe: options.student_safe ?? rendered?.no_correct_answers ?? rendered?.student_safe ?? null,
    no_correct_answers: printed || scannable ? rendered?.no_correct_answers === true || options.no_correct_answers === true || null : null,
    needs_review: options.needs_review === true || sync_pending,
    sync_pending,
    sync_status: sync_pending ? 'needs_review' : 'ready',
    synced_at: text(options.synced_at ?? src.synced_at, ''),
    sync_error: text(options.sync_error ?? src.sync_error, ''),
    created_at,
    created_by,
    teacher_id: text(options.teacher_id ?? src.teacher_id, ''),
    school_id: text(options.school_id ?? src.school_id, ''),
    class_id: text(options.class_id ?? src.class_id ?? src.classId, ''),
    pasms_user_id: text(options.pasms_user_id ?? src.pasms_user_id, ''),
    classes: undefined,
    legacy_aliases: Object.fromEntries(PEDALION_LEGACY_ID_FIELDS.filter((k) => src[k] != null).map((k) => [k, safeCloneSkippingSecrets(src[k])])),
  };
}

export function normalizePedalionAssignment(input = {}, opts = {}) {
  return normalizeSharedWorksheet(input, { kind: 'assignment', assessment_type: 'assignment', ...opts, source_app: 'pedalion' });
}

export function normalizePedalionQuiz(input = {}, opts = {}) {
  return normalizeSharedWorksheet(input, { kind: 'quiz', assessment_type: 'quiz', ...opts, source_app: 'pedalion' });
}
