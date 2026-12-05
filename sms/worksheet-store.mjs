// Worksheet registry + per-question result storage for PASMS (Scan/Skorz/Pedalion integration).
// Shared 6-digit worksheet_id; answer keys stored here; no grading authority (PASMS gradeFromPercent remains sole authority).
import { randomUUID } from 'node:crypto';

const WORKSHEETS = 'worksheets';
const QUESTION_RESULTS = 'question_results';
const ID_RE = /^\d{6}$/;
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function isValidWorksheetId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

function assertId(id) {
  if (!isValidWorksheetId(id)) throw new Error('invalid-argument: worksheet_id must be a 6-digit numeric string');
}

function qids(questions) {
  const keys = Object.keys(questions || {}).filter((k) => /^q\d+$/.test(k));
  return keys.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

export function normalizeWorksheet(raw = {}, { now = () => new Date().toISOString(), created_by = 'system' } = {}) {
  const worksheet_id = String(raw.worksheet_id ?? '').trim();
  assertId(worksheet_id);
  const questions = raw.questions && typeof raw.questions === 'object' ? raw.questions : {};
  const question_ids = Array.isArray(raw.question_ids) && raw.question_ids.length ? raw.question_ids.map(String) : qids(questions);
  if (question_ids.length === 0) throw new Error('invalid-argument: questions required');
  const answer_key = raw.answer_key && typeof raw.answer_key === 'object' ? raw.answer_key : {};
  for (const qid of question_ids) {
    if (!questions[qid]) throw new Error(`invalid-argument: missing question ${qid}`);
    if (!answer_key[qid]) throw new Error(`invalid-argument: missing answer_key for ${qid}`);
  }
  const points_per_question = raw.points_per_question && typeof raw.points_per_question === 'object' ? raw.points_per_question : {};
  const total_points = Number.isFinite(Number(raw.total_points))
    ? Number(raw.total_points)
    : question_ids.reduce((s, q) => s + Number(points_per_question[q] ?? answer_key[q]?.points ?? 0), 0);
  return {
    worksheet_id,
    source: String(raw.source || 'pasms'),
    grade: String(raw.grade || ''),
    subject_id: String(raw.subject_id || ''),
    topic: String(raw.topic || ''),
    question_ids,
    questions,
    answer_key,
    points_per_question,
    total_points,
    created_at: String(raw.created_at || now()),
    created_by: String(raw.created_by || created_by),
  };
}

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

export async function putWorksheet(db, worksheet, opts = {}) {
  const ws = normalizeWorksheet(worksheet, opts);
  const ref = db.collection(WORKSHEETS).doc(ws.worksheet_id);
  const existing = await ref.get();
  if (existing.exists) return { created: false, worksheet: { id: existing.id, ...(existing.data() || {}) } };
  await ref.set(ws);
  return { created: true, worksheet: ws };
}

function answerToKey(answer, meta = {}) {
  // meta may be an answer-key question object ({answer, correct_index, type}) or a primitive.
  const m = meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : { answer: meta };
  const raw = answer != null ? answer : m.answer;
  const a = String(raw ?? '').trim();
  const letterFromIndex = Number.isInteger(m.correct_index) && m.correct_index >= 0 && m.correct_index < 26
    ? String.fromCharCode(65 + m.correct_index) : null;
  const letterMatch = a.match(/^([A-E])(?:\b|[.\)\-:])/i);
  const letter = letterFromIndex || (letterMatch ? letterMatch[1].toUpperCase() : (/^[A-E]$/i.test(a) ? a.toUpperCase() : null));
  if (letter) return { answer: a || letter, bubble: letter, points: 20 };
  return { answer: a, points: 20 };
}

function keyQuestions(entry) {
  if (!entry || typeof entry !== 'object') return {};
  if (entry.answers && typeof entry.answers === 'object') return entry.answers; // simple {q1:'A'} shape
  if (entry.questions && typeof entry.questions === 'object') return entry.questions; // Pedalion answer file shape
  return {};
}

function gradeOrder(grade) {
  const g = String(grade || '').trim().toLowerCase();
  if (g === 'pre-k' || g === 'prek' || g === 'pre k') return 0;
  const m = g.match(/(\d+)/);
  return m ? Number(m[1]) : 999;
}

export async function importPedalionWorksheets(db, { assignments, answerKeys, source = 'pedalion', now = () => new Date().toISOString(), created_by = 'admin' } = {}) {
  const items = Array.isArray(assignments?.items) ? assignments.items : (Array.isArray(assignments) ? assignments : []);
  const keys = Array.isArray(answerKeys?.items) ? answerKeys.items : (Array.isArray(answerKeys) ? answerKeys : []);
  // Deterministic unique 6-digit IDs for the 110-worksheet Pedalion set:
  // sort by (grade order, assignment_number, filename) then assign 100001..100110.
  const ordered = items.map((a, idx) => ({ a, idx })).sort((x, y) => {
    const ga = gradeOrder(x.a.grade), gb = gradeOrder(y.a.grade);
    if (ga !== gb) return ga - gb;
    const na = Number(x.a.assignment_number) || 0, nb = Number(y.a.assignment_number) || 0;
    if (na !== nb) return na - nb;
    return String(x.a.filename || '').localeCompare(String(y.a.filename || '')) || (x.idx - y.idx);
  });
  const keyByName = new Map();
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const rawName = String(k.worksheet || k.filename || '');
    const name = rawName.replace(/_Answer(\.[a-z0-9]+)?$/i, '').replace(/\.[a-z0-9]+$/i, '');
    const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (rawName) keyByName.set(rawName, keyQuestions(k));
    if (name) keyByName.set(name, keyQuestions(k));
    const combo = `g:${norm(k.grade)}|n:${Number(k.assignment_number) || 0}|t:${norm(k.topic)}`;
    keyByName.set(combo, keyQuestions(k));
    keyByName.set(`idx:${i}`, keyQuestions(k));
  }
  let imported = 0;
  let skipped = 0;
  const errors = [];
  const worksheets = [];
  for (let pos = 0; pos < ordered.length; pos++) {
    const { a, idx } = ordered[pos];
    const n = Number(a.assignment_number);
    if (!Number.isFinite(n) || n <= 0) { errors.push({ assignment_number: a?.assignment_number, message: 'invalid assignment_number' }); continue; }
    // Deterministic unique 6-digit IDs: sorted by (grade, assignment_number, filename) => 100001..n.
    // This keeps the real 110-worksheet Pedalion set stable as 100001-100110.
    const worksheet_id = String(100001 + pos).padStart(6, '0');
    if (!isValidWorksheetId(worksheet_id)) { errors.push({ assignment_number: a?.assignment_number, message: 'worksheet_id out of range' }); continue; }
    const questions = a.questions && typeof a.questions === 'object' ? a.questions : {};
    const question_ids = qids(questions);
    const rawName = String(a.filename || '');
    const baseName = rawName.replace(/\.[a-z0-9]+$/i, '');
    const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const combo = `g:${norm(a.grade)}|n:${Math.trunc(n)}|t:${norm(a.topic)}`;
    const answers = keyByName.get(rawName) || keyByName.get(baseName) || keyByName.get(combo) || keyByName.get(`idx:${idx}`) || {};
    const answer_key = Object.fromEntries(question_ids.map((qid) => [qid, answerToKey(answers[qid]?.answer ?? answers[qid], answers[qid])]));
    const points_per_question = Object.fromEntries(question_ids.map((qid) => [qid, Number(answer_key[qid]?.points ?? 20)]));
    const total_points = question_ids.reduce((s, q) => s + Number(points_per_question[q] || 0), 0);
    const ws = { worksheet_id, source, grade: String(a.grade || ''), subject_id: 'english', topic: String(a.topic || ''), assignment_number: Math.trunc(n), source_filename: rawName, question_ids, questions, answer_key, points_per_question, total_points, created_at: now(), created_by };
    const res = await putWorksheet(db, ws, { now, created_by });
    if (res.created) { imported++; worksheets.push(res.worksheet); } else { skipped++; }
  }
  return { imported, skipped, errors, worksheets };
}

function validResult(r) {
  if (!r || typeof r !== 'object') return 'record required';
  if (!isValidWorksheetId(String(r.worksheet_id || ''))) return 'worksheet_id must be 6 digits';
  if (typeof r.student_id !== 'string' || !r.student_id.trim()) return 'student_id required';
  if (!/^q\d+$/.test(String(r.question_id || ''))) return 'question_id required';
  if (typeof r.correct !== 'boolean') return 'correct must be boolean';
  const pa = Number(r.points_awarded);
  const pp = Number(r.points_possible);
  if (!Number.isFinite(pa) || pa < 0) return 'points_awarded invalid';
  if (!Number.isFinite(pp) || pp < 0) return 'points_possible invalid';
  if (pa > pp) return 'points_awarded > points_possible';
  return null;
}

export async function recordQuestionResults(db, records = [], { now = () => new Date().toISOString(), graded_by = 'system' } = {}) {
  const list = Array.isArray(records) ? records : [];
  const written = [];
  for (const r of list) {
    const err = validResult(r);
    if (err) throw new Error(`invalid-argument: ${err}`);
    const row = {
      worksheet_id: String(r.worksheet_id),
      student_id: String(r.student_id).trim(),
      question_id: String(r.question_id),
      correct: r.correct === true,
      points_awarded: round2(r.points_awarded),
      points_possible: round2(r.points_possible),
      response: r.response == null ? '' : String(r.response),
      subject_id: r.subject_id == null ? '' : String(r.subject_id),
      term: r.term == null ? '' : String(r.term),
      graded_by: String(graded_by),
      graded_at: now(),
    };
    // Deterministic id: re-grading same student/question updates that row (no duplicates).
    const id = `${row.worksheet_id}__${row.student_id}__${row.question_id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    await db.collection(QUESTION_RESULTS).doc(id).set(row);
    written.push(row);
  }
  return { written: written.length, records: written };
}

export async function listQuestionResults(db, { worksheet_id } = {}) {
  const snap = await db.collection(QUESTION_RESULTS).get();
  let rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
  if (worksheet_id) rows = rows.filter((r) => String(r.worksheet_id) === String(worksheet_id));
  return rows.sort((a, b) => String(a.question_id).localeCompare(String(b.question_id)) || String(a.student_id).localeCompare(String(b.student_id)));
}
