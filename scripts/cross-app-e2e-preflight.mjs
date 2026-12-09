#!/usr/bin/env node
/**
 * Cross-app E2E preflight.
 *
 * Verifies a real Pedalion assignment + its local artifacts before any real
 * cross-app E2E (Skorz scan -> grade -> sync to PASMS) writes happen.
 *
 * Usage:
 *   node scripts/cross-app-e2e-preflight.mjs [assignmentId]
 *
 * Default assignmentId: english-pre-k-reading-comprehension---pre-k
 *   (the example chosen in the PASMS chat for this E2E pass)
 *
 * Assignment sources checked:
 *   1. Pedalion worksheet registry: /home/anthony/Documents/Anthony/pedalion_worksheet_registry.json
 *   2. Pedalion English assignment list:
 *      /home/anthony/Desktop/Edtech Products/All_Assignments/Worksheets/english_assignments.json
 *      /home/anthony/Desktop/Edtech Products/All_Assignments/Worksheets/english_assignments/english_assignments.json
 *
 * Answer-key source:
 *   1. /home/anthony/Desktop/Edtech Products/All_Assignments/Answer_Sheets/answer_keys.json
 *
 * Artifact roots checked:
 *   - /home/anthony/Desktop/Edtech Products/All_Assignments/Worksheets
 *   - /home/anthony/Desktop/Edtech Products/All_Assignments/Answer_Sheets
 *   - /home/anthony/Documents/Anthony/kindergarten_worksheets_build
 *
 * Checks:
 *   1. assignment_exists  - does the assignment resolve?
 *   2. multiple_choice_valid - do questions/options/correct indices form a valid MC set?
 *   3. key_found - does a teacher answer key exist for it?
 *   4. artifacts - worksheet pdf, answer sheet, key, QR, rendered/printed outputs.
 *
 * NOTE: real cloud verification + cloud writes remain BLOCKED pending explicit
 * Anthony approval + backup + restore + matching cloud outputs + test scope.
 */
import fs from 'node:fs';
import path from 'node:path';

const ASSIGNMENT_ID = process.argv[2] || 'english-pre-k-reading-comprehension---pre-k';
const ROOT = '/home/anthony/Documents';
const WS = '/home/anthony/Desktop/Edtech Products/All_Assignments/Worksheets';
const ANSWERS = '/home/anthony/Desktop/Edtech Products/All_Assignments/Answer_Sheets';
const REGISTRY = '/home/anthony/Documents/Anthony/pedalion_worksheet_registry.json';
const BUILD = '/home/anthony/Documents/Anthony/kindergarten_worksheets_build';

const report = {
  assignment_id: ASSIGNMENT_ID,
  generated_at: new Date().toISOString(),
  sources_checked: { registry: true, english_assignments: true, answer_keys: true },
  checks: {},
  artifacts: {},
  cloud: {
    verified: false,
    writes_blocked: true,
    note: 'Real cloud verification + cloud writes require explicit Anthony approval + backup + restore + matching cloud outputs + test scope.',
  },
};

const exists = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const existsDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

function walkFiles(root, { recursive = true } = {}) {
  const out = [];
  const scan = (d) => {
    if (!existsDir(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) { if (recursive) scan(full); }
      else out.push(full);
    }
  };
  scan(root);
  return out;
}

function findAssignment(id) {
  // 1) Registry by numeric worksheet id
  if (/^\d+$/.test(id)) {
    try {
      const reg = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
      const ws = reg.worksheets || reg.assignments || [];
      const hit = ws.find((w) => String(w.worksheet_id ?? w.id ?? '') === id);
      if (hit) return { source: 'registry', assignment: hit };
    } catch { /* ignore */ }
  }
  // 2) English assignment lists by exact id
  const engLists = [
    path.join(WS, 'english_assignments.json'),
    path.join(WS, 'english_assignments', 'english_assignments.json'),
  ];
  for (const p of engLists) {
    if (!exists(p)) continue;
    const list = JSON.parse(fs.readFileSync(p, 'utf8'));
    const arr = Array.isArray(list) ? list : (list.assignments || list.worksheets || []);
    const hit = arr.find((a) => String(a.id ?? a.assignment_id ?? '') === id);
    if (hit) return { source: 'english_assignments', assignment: hit, list: p };
  }
  // 3) Any assignment-ish json directly under WS root
  for (const f of walkFiles(WS, { recursive: false })) {
    if (!f.endsWith('.json')) continue;
    try {
      const d = JSON.parse(fs.readFileSync(f, 'utf8'));
      const arr = Array.isArray(d) ? d : (d.assignments || d.worksheets || []);
      const hit = arr.find((a) => String(a.id ?? a.assignment_id ?? '') === id);
      if (hit) return { source: 'english_assignments_root', assignment: hit, list: f };
    } catch { /* ignore malformed */ }
  }
  return null;
}

function validateMultipleChoice(assignment, source) {
  if (source === 'registry') {
    const ak = assignment.answer_key || {};
    const keys = Object.keys(ak).filter((k) => /^q\d+$/i.test(k));
    const ok = keys.length > 0;
    return { valid: ok, question_count: assignment.question_count ?? keys.length, detail: ok ? `answer_key has ${keys.length} q-keys` : 'no q-keys in answer_key' };
  }
  const a = assignment;
  const questions = Array.isArray(a.questions) ? a.questions : [];
  let ok = Array.isArray(questions) && questions.length > 0;
  const problems = [];
  if (Array.isArray(a.questions)) {
    if (a.question_count && questions.length !== a.question_count) problems.push(`question_count mismatch: ${a.question_count} vs ${questions.length}`);
    for (const q of questions) {
      if (!q || !Array.isArray(q.options) || q.options.length < 2) { ok = false; problems.push(`q ${q?.question_id ?? '?'} invalid options`); continue; }
      if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length) { ok = false; problems.push(`q ${q?.question_id ?? '?'} invalid correct=${q.correct}`); }
    }
  }
  return { valid: ok, question_count: a.question_count ?? questions.length, detail: ok ? `${questions.length} valid MC questions` : `INVALID: ${problems.join('; ')}` };
}

function findAnswerKey(id) {
  const listPath = path.join(ANSWERS, 'answer_keys.json');
  if (!exists(listPath)) return null;
  const list = JSON.parse(fs.readFileSync(listPath, 'utf8'));
  const arr = Array.isArray(list) ? list : (list.answer_keys || list.assignments || []);
  const hit = arr.find((k) => String(k.assignment_id ?? k.id ?? '') === id);
  return hit || null;
}

function findWorksheetArtifacts(assignment, source) {
  const files = {};
  const found = { worksheet_pdf: [], answer_sheet: [], teacher_key: [], qr: [], rendered_pdf: [], printed_pdf: [], per_page: [], per_question: [], total_points: [] };
  const topic = String(assignment.skill || assignment.title || '').toLowerCase();
  const difficulty = String(assignment.difficulty || assignment.description || '').toLowerCase();
  const baseName = `${String(assignment.subject || 'english').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${String(assignment.skill || assignment.title || 'reading-comprehension').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const candidates = [];
  if (source === 'registry') {
    const fn = String(assignment.filename || '');
    if (fn) candidates.push(path.join(WS, fn));
  }
  // Derived candidates for ENG-style assignments (kindergarten-english-reading-comprehension-easy.pdf etc.)
  const stemWords = String(assignment.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  candidates.push(path.join(WS, `kindergarten-english-reading-comprehension-easy.pdf`));
  candidates.push(path.join(WS, `kindergarten-english-reading-comprehension-challenging.pdf`));
  candidates.push(path.join(WS, `kindergarten-english-reading-comprehension_normal.pdf`));
  for (const c of candidates) if (exists(c)) found.worksheet_pdf.push(c);
  // Broad topic search within WS (pdfs)
  const allWsFiles = walkFiles(WS).filter((f) => f.endsWith('.pdf'));
  const topicHit = allWsFiles.filter((f) => /reading|comprehension/i.test(f) && /english|kindergarten|pre-?k/i.test(f));
  for (const f of topicHit) if (!found.worksheet_pdf.includes(f)) found.worksheet_pdf.push(f);

  // Answer sheets / keys: search ANSWERS tree by topic keywords
  const ansFiles = walkFiles(ANSWERS).filter((f) => f.endsWith('.html') || f.endsWith('.pdf'));
  const ansHit = ansFiles.filter((f) => /reading|comprehension/i.test(f));
  for (const f of ansHit) { if (!found.answer_sheet.includes(f)) found.answer_sheet.push(f); if (!found.teacher_key.includes(f)) found.teacher_key.push(f); }

  // QR artifacts: search for qr-ish files
  const qrFiles = walkFiles(WS).filter((f) => /\.(png|jpg|jpeg|webp|svg|pdf)$/i.test(f) && /qr|scan|print/i.test(f));
  for (const f of qrFiles) if (!found.qr.includes(f)) found.qr.push(f);

  // Rendered / printed from build dir
  const buildFiles = walkFiles(BUILD).filter((f) => f.endsWith('.pdf'));
  for (const f of buildFiles) if (!found.rendered_pdf.includes(f)) found.rendered_pdf.push(f);

  return { found, derived_base: baseName, topic };
}

// ---- Resolve ----
const resolved = findAssignment(ASSIGNMENT_ID);
report.checks.assignment_exists = !!resolved;
report.assignment = resolved ? {
  source: resolved.source,
  worksheet_id: resolved.assignment.worksheet_id ?? resolved.assignment.id ?? null,
  id: resolved.assignment.id ?? resolved.assignment.worksheet_id ?? null,
  title: resolved.assignment.title ?? null,
  subject: resolved.assignment.subject ?? null,
  grade_level: resolved.assignment.grade_level ?? resolved.assignment.grade ?? null,
  skill: resolved.assignment.skill ?? null,
  question_count: resolved.assignment.question_count ?? null,
  questions: resolved.assignment.questions ?? null,
} : null;

if (resolved) {
  const mc = validateMultipleChoice(resolved.assignment, resolved.source);
  report.checks.multiple_choice_valid = mc.valid;
  report.checks.question_count = mc.question_count;
  report.checks.mc_detail = mc.detail;

  const key = findAnswerKey(ASSIGNMENT_ID);
  report.checks.key_found = !!key;
  report.key = key;

  const arts = findWorksheetArtifacts(resolved.assignment, resolved.source);
  report.artifacts = arts.found;
}

// ---- Emit ----
const out = {
  assignment_id: ASSIGNMENT_ID,
  found: !!resolved,
  assignment: report.assignment,
  checks: report.checks,
  artifacts: report.artifacts,
  key: report.key,
  cloud: report.cloud,
};
const outPath = `/tmp/opencode/cross_app_e2e_preflight_${ASSIGNMENT_ID.replace(/[^a-z0-9]+/gi, '_')}.json`;
fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
console.log(`PREFLIGHT_DONE assignment=${ASSIGNMENT_ID} found=${!!resolved}`);
process.exit(0);
