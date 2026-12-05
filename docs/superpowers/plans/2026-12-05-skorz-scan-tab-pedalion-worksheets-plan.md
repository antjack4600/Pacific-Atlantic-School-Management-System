# Skorz Scan Tab + Pedalion Worksheets + Question-Miss Stats Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a PASMS Scan tab that grades printed bubble sheets via local OMR, stores Pedalion worksheets/answer keys under shared 6-digit `worksheet_id`s, records per-question outcomes, and shows question-miss stats in Analytics.

**Architecture:** Build on clean PASMS HEAD (`15ea7e9`) in an isolated worktree (not the dirty main worktree). Add a focused worksheet/question-result store (`sms/worksheet-store.mjs`) over the existing LocalFirestore-shaped `db`, extend `app/analytics.mjs` with a pure `questionMissStats`, port Skorz OMR pure modules from Skorz commit `b329139` into PASMS `app/scantron/` (copy + tests), then wire Electron IPC + renderer Scan tab + Analytics miss-stats view. PASMS `gradeFromPercent` (via `sms:submitGrade`) remains the only stored-grade authority; Skorz `gradeFromRaw` is never used for stored PASMS grades.

**Tech Stack:** Node.js ESM, `node:test`, Electron (existing main/preload/renderer), LocalFirestore-compatible `db` (`collection().doc().get/set`, `collection().get()`), vanilla HTML/CSS/JS renderer, existing `sms:submitGrade`/`sms:getAnalytics` patterns.

**Spec:** `docs/superpowers/specs/2026-12-05-skorz-scan-tab-pedalion-worksheet-db-design.md` (approved by Anthony 2026-12-05: “approve + build on HEAD + 6-digit IDs + ignore assignment-form”).

## Global Constraints

- Build on PASMS HEAD (`15ea7e9`) only; do not use/modify the dirty main worktree’s staged rollback.
- `worksheet_id` is a unique 6-digit numeric string (`/^\d{6}$/`); first Pedalion import seeds `100001`–`100110`.
- PASMS `sms/grading.mjs` `gradeFromPercent` is the single grading authority for any stored grade; never call/import Skorz `gradeFromRaw` for stored PASMS grades.
- Grade doc shape remains ruled (`isValidGrade`); no `class_id`, no per-question detail in grade docs. Per-question data goes only to `/question_results`.
- Scan identity comes from roster `student_id` (selected), never free-text student name.
- Teacher confirmation is mandatory before any grade/question-result write; no auto-confirm, no silent grading.
- OMR is local only. No cloud AI/vision, no network, no remote content, no secrets in repo/chat.
- Camera/security exception is narrow only: allow `media` permission (deny all others), CSP adds `media-src blob:` and `img-src ... blob:`; keep `connect-src 'none'`, `will-navigate` block, `setWindowOpenHandler` deny, sandbox/contextIsolation/webSecurity unchanged.
- Ignore Skorz `web/assignment-form.*` (parallel session, broken); port only from Skorz commit `b329139`.
- No payment, no tax/disbursement behavior changes, no grading-band changes.

## Review Focus

- Unconfirmed OMR output must never write grades or question results (`__unreviewed__` / uncertain reading blocks confirm).
- A grade written from Scan must match PASMS authority (re-derived by `sms:submitGrade`/`gradeFromPercent`), not Skorz rounding.
- Duplicate worksheet import/recording must not overwrite existing worksheet/answer-key/grade data silently (idempotent skip or explicit conflict error).
- Renderer-inserted worksheet/student/question values must be escaped (`escapeHtml`/`textContent`), never raw HTML.
- Camera permission/CSP change must allow only media capture + blob preview; `connect-src 'none'` and navigation guards remain intact.

---
## File Structure

- Create: `sms/worksheet-store.mjs` — worksheet registry + question-result persistence/validation + Pedalion import (idempotent).
- Create: `tests/worksheet-store.test.mjs` — node:test coverage for worksheet/result store + import idempotency.
- Modify: `app/analytics.mjs` — add pure `questionMissStats(question_results, { worksheet_id })`.
- Modify: `tests/analytics.test.mjs` — cover miss-stats aggregation.
- Create: `app/scantron/scantron-layout.mjs` — ported from Skorz `b329139` (bubble geometry).
- Create: `app/scantron/scantron.mjs` — ported from Skorz `b329139` (OMR reading/classification).
- Create: `app/scantron/scantron-review.mjs` — ported from Skorz `b329139` (review mapping / uncertain gate).
- Create: `app/scantron/video-frame.mjs` — ported from Skorz `b329139` (frame timing helper).
- Create: `app/scantron/scantron-reader.mjs` — browser image/video bridge (adapted from Skorz web reader).
- Create: `tests/scantron.test.mjs` — ported/adapted from Skorz scantron tests.
- Create: `tests/scantron-review.test.mjs` — ported/adapted from Skorz review-mapping tests.
- Create: `tests/video-frame.test.mjs` — ported/adapted from Skorz video-frame tests.
- Modify: `app/electron/main.mjs` — narrow `media` permission + CSP `media-src/img-src blob:`; add `sms:importWorksheets`, `sms:getWorksheets`, `sms:getQuestionResults`, `sms:recordQuestionResults` IPC (validated, server-side actor).
- Modify: `app/electron/preload.cjs` — expose the new worksheet/scan-result channels.
- Modify: `app/electron/renderer.html` — add Scan tab + Analytics “Question miss stats” block.
- Modify: `app/electron/renderer.js` — Scan tab flow (roster->worksheet->capture/OMR->review->confirm => `sms:submitGrade` + `sms:recordQuestionResults`), analytics miss-stats render.
- Modify: `app/electron/style.css` — minimal styles for scan/review/miss-bars (reuse existing tokens).
- Modify: `tests/app/package-contract.test.mjs` (only if contract expectations require) — keep package/electron contract green.

### Task 1: Worksheet + Question-Result Store (A1 data core)

**Files:**
- Create: `sms/worksheet-store.mjs`
- Test: `tests/worksheet-store.test.mjs`

**Interfaces:**
- Consumes: `db` with `collection(name).doc(id).get()/set()` and `collection(name).get()` (LocalFirestore-compatible).
- Produces:
  - `isValidWorksheetId(id): boolean` (`/^\d{6}$/`).
  - `normalizeWorksheet(raw, { now, created_by }): worksheet` (throws `Error('invalid-argument: ...')` on bad shape/id).
  - `recordQuestionResults(db, records, { now, graded_by }): Promise<{written:number, records:object[]}>` (validates, sets deterministic doc ids).
  - `listWorksheets(db): Promise<object[]>`
  - `listQuestionResults(db, { worksheet_id }): Promise<object[]>`
  - `importPedalionWorksheets(db, { assignments, answerKeys, source='pedalion', now, created_by }): Promise<{imported:number, skipped:number, errors:object[], worksheets:object[]}>` (idempotent by `worksheet_id`; never overwrites existing).

- [ ] **Step 1: Write the failing test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import { isValidWorksheetId, importPedalionWorksheets, recordQuestionResults, listQuestionResults } from '../sms/worksheet-store.mjs';

test('worksheet_id must be a 6-digit numeric string', () => {
  assert.equal(isValidWorksheetId('100001'), true);
  assert.equal(isValidWorksheetId('10001'), false);
  assert.equal(isValidWorksheetId('A00001'), false);
});

test('importPedalionWorksheets seeds 100001+ and is idempotent (no overwrite)', async () => {
  const db = await createLocalFirestore('');
  const assignments = { items: [
    { assignment_number: 1, grade: 'Grade 1', topic: 'Action Verbs', questions: { q1:{type:'multiple_choice', text:'Pick', options:['run','blue']}, q2:{type:'short_answer', text:'Verb?'}, q3:{type:'matching', text:'Match'}, q4:{type:'ordering', text:'Order'}, q5:{type:'fill_in_blank', text:'___'} } },
  ] };
  const answerKeys = { items: [{ worksheet: 'Grade_1_Action_Verbs_Worksheet.docx', answers: { q1:'A', q2:'run', q3:'1-b,2-a', q4:'1,2,3', q5:'run' } }] };
  const r1 = await importPedalionWorksheets(db, { assignments, answerKeys, now: () => '2026-12-05T00:00:00Z', created_by: 'admin' });
  assert.equal(r1.imported, 1);
  assert.equal(r1.worksheets[0].worksheet_id, '100001');
  assert.equal(r1.worksheets[0].answer_key.q1.answer, 'A');
  const r2 = await importPedalionWorksheets(db, { assignments, answerKeys, now: () => '2026-12-05T00:00:00Z', created_by: 'admin' });
  assert.equal(r2.imported, 0);
  assert.equal(r2.skipped, 1);
});

test('recordQuestionResults validates and stores per-question rows', async () => {
  const db = await createLocalFirestore('');
  await importPedalionWorksheets(db, {
    assignments: { items: [{ assignment_number: 1, grade: 'Grade 1', topic: 'T', questions: { q1:{type:'multiple_choice', text:'t', options:['a','b']}, q2:{type:'short_answer',text:'t'}, q3:{type:'matching',text:'t'}, q4:{type:'ordering',text:'t'}, q5:{type:'fill_in_blank',text:'t'} } }] },
    answerKeys: { items: [{ worksheet: 'Grade_1_T_Worksheet.docx', answers: { q1:'A',q2:'x',q3:'1-a',q4:'1,2',q5:'x' } }] },
    now: () => '2026-12-05T00:00:00Z', created_by: 'admin',
  });
  const res = await recordQuestionResults(db, [
    { worksheet_id: '100001', student_id: 's1', question_id: 'q1', correct: false, points_awarded: 0, points_possible: 20, subject_id: 'english', term: 'T1' },
    { worksheet_id: '100001', student_id: 's1', question_id: 'q2', correct: true, points_awarded: 20, points_possible: 20, subject_id: 'english', term: 'T1' },
  ], { now: () => '2026-12-05T01:00:00Z', graded_by: 't1' });
  assert.equal(res.written, 2);
  const rows = await listQuestionResults(db, { worksheet_id: '100001' });
  assert.equal(rows.length, 2);
  assert.equal(rows.find(r => r.question_id === 'q1').correct, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/worksheet-store.test.mjs` (cwd `/tmp/opencode/pasms-skorz-a1`)
Expected: FAIL with "Cannot find module '../sms/worksheet-store.mjs'"

- [ ] **Step 3: Implement worksheet store**

```js
// sms/worksheet-store.mjs
const WORKSHEETS = 'worksheets';
const QUESTION_RESULTS = 'question_results';
const ID_RE = /^\d{6}$/;
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function isValidWorksheetId(id) { return typeof id === 'string' && ID_RE.test(id); }
function assertId(id) { if (!isValidWorksheetId(id)) throw new Error('invalid-argument: worksheet_id must be a 6-digit numeric string'); }
function qids(questions) { const keys = Object.keys(questions || {}).filter(k => /^q\d+$/.test(k)); return keys.sort((a,b)=>Number(a.slice(1))-Number(b.slice(1))); }

export function normalizeWorksheet(raw = {}, { now = () => new Date().toISOString(), created_by = 'system' } = {}) {
  const worksheet_id = String(raw.worksheet_id ?? '').trim();
  assertId(worksheet_id);
  const questions = (raw.questions && typeof raw.questions === 'object') ? raw.questions : {};
  const question_ids = Array.isArray(raw.question_ids) && raw.question_ids.length ? raw.question_ids.map(String) : qids(questions);
  if (question_ids.length === 0) throw new Error('invalid-argument: questions required');
  const answer_key = (raw.answer_key && typeof raw.answer_key === 'object') ? raw.answer_key : {};
  for (const qid of question_ids) {
    if (!questions[qid]) throw new Error(`invalid-argument: missing question ${qid}`);
    if (!answer_key[qid]) throw new Error(`invalid-argument: missing answer_key for ${qid}`);
  }
  const points_per_question = (raw.points_per_question && typeof raw.points_per_question === 'object') ? raw.points_per_question : {};
  const total_points = Number.isFinite(Number(raw.total_points)) ? Number(raw.total_points)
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
  return snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }))
    .sort((a,b)=>String(a.worksheet_id).localeCompare(String(b.worksheet_id)));
}

export async function getWorksheet(db, worksheet_id) {
  assertId(String(worksheet_id||''));
  const snap = await db.collection(WORKSHEETS).doc(String(worksheet_id)).get();
  return snap.exists ? ({ id: snap.id, ...(snap.data() || {}) }) : null;
}

export async function putWorksheet(db, worksheet, opts = {}) {
  const ws = normalizeWorksheet(worksheet, opts);
  const ref = db.collection(WORKSHEETS).doc(ws.worksheet_id);
  const existing = await ref.get();
  if (existing.exists) return { created: false, worksheet: { id: existing.id, ...(existing.data() || {}) } };
  await ref.set(ws);
  return { created: true, worksheet: ws };
}

function answerToKey(answer) {
  const a = String(answer ?? '').trim();
  if (/^[A-E]$/i.test(a)) return { answer: a.toUpperCase(), bubble: a.toUpperCase(), points: 20 };
  return { answer: a, points: 20 };
}

export async function importPedalionWorksheets(db, { assignments, answerKeys, source = 'pedalion', now = () => new Date().toISOString(), created_by = 'admin' } = {}) {
  const items = Array.isArray(assignments?.items) ? assignments.items : (Array.isArray(assignments) ? assignments : []);
  const keys = Array.isArray(answerKeys?.items) ? answerKeys.items : (Array.isArray(answerKeys) ? answerKeys : []);
  const keyByFile = new Map(keys.map(k => [String(k.worksheet || ''), k.answers || {}]));
  let imported = 0, skipped = 0; const errors = []; const worksheets = [];
  for (const a of items) {
    const n = Number(a.assignment_number);
    if (!Number.isFinite(n) || n <= 0) { errors.push({ assignment_number: a?.assignment_number, message: 'invalid assignment_number' }); continue; }
    const worksheet_id = String(Math.trunc(n)).padStart(6, '0');
    if (!isValidWorksheetId(worksheet_id)) { errors.push({ assignment_number: a?.assignment_number, message: 'worksheet_id out of range' }); continue; }
    const questions = a.questions && typeof a.questions === 'object' ? a.questions : {};
    const question_ids = qids(questions);
    const answers = keyByFile.get(String(a.filename || '')) || {};
    const answer_key = Object.fromEntries(question_ids.map(qid => [qid, answerToKey(answers[qid])]));
    const points_per_question = Object.fromEntries(question_ids.map(qid => [qid, Number(answer_key[qid]?.points ?? 20)]));
    const total_points = question_ids.reduce((s,q)=>s + Number(points_per_question[q]||0), 0);
    const ws = { worksheet_id, source, grade: String(a.grade||''), subject_id: 'english', topic: String(a.topic||''), question_ids, questions, answer_key, points_per_question, total_points, created_at: now(), created_by };
    const res = await putWorksheet(db, ws, { now, created_by });
    if (res.created) { imported++; worksheets.push(res.worksheet); } else { skipped++; }
  }
  return { imported, skipped, errors, worksheets };
}

function validResult(r) {
  if (!r || typeof r !== 'object') return 'record required';
  if (!isValidWorksheetId(String(r.worksheet_id||''))) return 'worksheet_id must be 6 digits';
  if (typeof r.student_id !== 'string' || !r.student_id.trim()) return 'student_id required';
  if (!/^q\d+$/.test(String(r.question_id||''))) return 'question_id required';
  if (typeof r.correct !== 'boolean') return 'correct must be boolean';
  const pa = Number(r.points_awarded), pp = Number(r.points_possible);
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
    const id = `${row.worksheet_id}__${row.student_id}__${row.question_id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    await db.collection(QUESTION_RESULTS).doc(id).set(row); // deterministic id => re-grade updates same row
    written.push(row);
  }
  return { written: written.length, records: written };
}

export async function listQuestionResults(db, { worksheet_id } = {}) {
  const snap = await db.collection(QUESTION_RESULTS).get();
  let rows = snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }));
  if (worksheet_id) rows = rows.filter(r => String(r.worksheet_id) === String(worksheet_id));
  return rows.sort((a,b)=>String(a.question_id).localeCompare(String(b.question_id)) || String(a.student_id).localeCompare(String(b.student_id)));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/worksheet-store.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add sms/worksheet-store.mjs tests/worksheet-store.test.mjs
git commit -m "feat(sms): add worksheet registry and question-result store"
```
### Task 2: Question-Miss Stats in Analytics (A1/A4 core)

**Files:**
- Modify: `app/analytics.mjs`
- Test: `tests/analytics.test.mjs`

**Interfaces:**
- Consumes: array of question-result rows `{ worksheet_id, student_id, question_id, correct }`.
- Produces: `export function questionMissStats(question_results, { worksheet_id } = {})` returning
  `[{ question_id, missed_count, total_count, miss_rate }]` sorted by `miss_rate desc, question_id asc`; counts distinct `student_id` per question; ignores rows for other worksheets.

- [ ] **Step 1: Write the failing test**

Append to `tests/analytics.test.mjs`:

```js
import { questionMissStats } from '../app/analytics.mjs';

test('questionMissStats reports missed_count/total_count/miss_rate per question for a worksheet', () => {
  const rows = [
    { worksheet_id: '100001', student_id: 's1', question_id: 'q1', correct: false },
    { worksheet_id: '100001', student_id: 's2', question_id: 'q1', correct: true },
    { worksheet_id: '100001', student_id: 's3', question_id: 'q1', correct: false },
    { worksheet_id: '100001', student_id: 's1', question_id: 'q2', correct: true },
    { worksheet_id: '100001', student_id: 's2', question_id: 'q2', correct: true },
    { worksheet_id: '100001', student_id: 's3', question_id: 'q2', correct: false },
    { worksheet_id: '999999', student_id: 's1', question_id: 'q1', correct: false }, // other worksheet ignored
  ];
  const stats = questionMissStats(rows, { worksheet_id: '100001' });
  assert.deepEqual(stats, [
    { question_id: 'q1', missed_count: 2, total_count: 3, miss_rate: 66.67 },
    { question_id: 'q2', missed_count: 1, total_count: 3, miss_rate: 33.33 },
  ]);
});

test('questionMissStats counts distinct student_id per question and returns [] for empty', () => {
  const rows = [
    { worksheet_id: '100001', student_id: 's1', question_id: 'q1', correct: false },
    { worksheet_id: '100001', student_id: 's1', question_id: 'q1', correct: false }, // duplicate student ignored
  ];
  assert.deepEqual(questionMissStats(rows, { worksheet_id: '100001' }), [
    { question_id: 'q1', missed_count: 1, total_count: 1, miss_rate: 100 },
  ]);
  assert.deepEqual(questionMissStats([], { worksheet_id: '100001' }), []);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/analytics.test.mjs`
Expected: FAIL "questionMissStats is not exported" / "is not a function"

- [ ] **Step 3: Implement `questionMissStats` in `app/analytics.mjs`**

Add:

```js
export function questionMissStats(question_results, { worksheet_id } = {}) {
  const rows = (Array.isArray(question_results) ? question_results : [])
    .filter((r) => r && (!worksheet_id || String(r.worksheet_id) === String(worksheet_id)));
  const byQ = new Map();
  for (const r of rows) {
    const qid = String(r.question_id || '');
    if (!qid) continue;
    if (!byQ.has(qid)) byQ.set(qid, new Map()); // student_id -> correct
    const byStudent = byQ.get(qid);
    const sid = String(r.student_id || '');
    if (!sid) continue;
    // keep latest-seen record per student/question (deterministic: last write wins)
    byStudent.set(sid, r.correct === true);
  }
  const out = [];
  for (const [question_id, byStudent] of byQ.entries()) {
    const total_count = byStudent.size;
    let missed_count = 0;
    for (const correct of byStudent.values()) if (!correct) missed_count += 1;
    const miss_rate = total_count > 0 ? round2((missed_count / total_count) * 100) : 0;
    out.push({ question_id, missed_count, total_count, miss_rate });
  }
  out.sort((a, b) => b.miss_rate - a.miss_rate || a.question_id.localeCompare(b.question_id, undefined, { numeric: true }));
  return out;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/analytics.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/analytics.mjs tests/analytics.test.mjs
git commit -m "feat(analytics): add questionMissStats per-worksheet miss rates"
```
### Task 3: Port Skorz OMR Pure Modules (A3 core, from b329139)

**Files:**
- Create: `app/scantron/scantron-layout.mjs` (copy from Skorz `b329139:src/scantron-layout.mjs`)
- Create: `app/scantron/scantron.mjs` (copy from `b329139:src/scantron.mjs`)
- Create: `app/scantron/scantron-review.mjs` (copy from `b329139:src/scantron-review.mjs`)
- Create: `app/scantron/video-frame.mjs` (copy from `b329139:src/video-frame.mjs`)
- Test: `tests/scantron.test.mjs`, `tests/scantron-review.test.mjs`, `tests/video-frame.test.mjs` (adapted from Skorz tests, import paths adjusted)

**Interfaces:**
- Produces (unchanged Skorz contracts, ESM):
  - `scantron-layout.mjs`: `SCANTRON_SHEET`, `getRegistrationMarkerCenters()`, `getBubbleCenters(questionIds)`
  - `scantron.mjs`: `classifyBubbleScores(scores)`, `findRegistrationMarkers(raster)`, `solveHomography(...)`, `readScantronSheet(...)` (keep full module)
  - `scantron-review.mjs`: `mapScantronReadingToQuestion(reading, keyBubble, pointsPossible)` (returns `needsReview` and `__unreviewed__` for uncertain)
  - `video-frame.mjs`: `extractVideoFrameTimes(durationSeconds, maxFrames)`

- [ ] **Step 1: Write the failing tests (ported, path-adjusted)**

Create `tests/video-frame.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractVideoFrameTimes } from '../app/scantron/video-frame.mjs';

test('extractVideoFrameTimes returns evenly spaced sample times within duration', () => {
  assert.deepEqual(extractVideoFrameTimes(10, 5).map((n) => Number(n.toFixed(2))), [0.5, 2.75, 5, 7.25, 9.5]);
});
test('extractVideoFrameTimes clamps to at least one frame and handles short clips', () => {
  assert.deepEqual(extractVideoFrameTimes(0, 5), [0]);
  assert.equal(extractVideoFrameTimes(2, 1).length, 1);
});
```

Create `tests/scantron-review.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { mapScantronReadingToQuestion } from '../app/scantron/scantron-review.mjs';

test('mapScantronReadingToQuestion marks certain marked answer correct/incorrect', () => {
  const correct = mapScantronReadingToQuestion({ bubble: 'A', status: 'marked', confidence: 0.9 }, 'A', 20);
  assert.equal(correct.correct, true); assert.equal(correct.needsReview, false);
  const wrong = mapScantronReadingToQuestion({ bubble: 'B', status: 'marked', confidence: 0.9 }, 'A', 20);
  assert.equal(wrong.correct, false); assert.equal(wrong.points, 0);
});
test('mapScantronReadingToQuestion flags uncertain for review (no silent auto-grade)', () => {
  const r = mapScantronReadingToQuestion({ bubble: null, status: 'uncertain', confidence: 0 }, 'A', 20);
  assert.equal(r.needsReview, true);
  assert.equal(r.studentBubble, '__unreviewed__');
  assert.equal(r.correct, false);
});
```

Create `tests/scantron.test.mjs` (minimal contract check; full Skorz suite optional):

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyBubbleScores } from '../app/scantron/scantron.mjs';

test('classifyBubbleScores detects a clear mark', () => {
  const r = classifyBubbleScores([0.01, 0.02, 0.65, 0.01, 0.02]);
  assert.equal(r.status, 'marked');
  assert.equal(r.bubble, 'C');
});
test('classifyBubbleScores returns uncertain/blank for low-confidence input', () => {
  const blank = classifyBubbleScores([0.01, 0.01, 0.01, 0.01, 0.01]);
  assert.equal(blank.status, 'blank');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/video-frame.test.mjs tests/scantron-review.test.mjs tests/scantron.test.mjs`
Expected: FAIL "Cannot find module '../app/scantron/...'

- [ ] **Step 3: Copy the Skorz modules from commit b329139 (verbatim, ESM)**

Run (from worktree):

```bash
mkdir -p app/scantron
git -C /home/anthony/Desktop/Skorz show b329139:src/scantron-layout.mjs > app/scantron/scantron-layout.mjs
git -C /home/anthony/Desktop/Skorz show b329139:src/scantron.mjs > app/scantron/scantron.mjs
git -C /home/anthony/Desktop/Skorz show b329139:src/scantron-review.mjs > app/scantron/scantron-review.mjs
git -C /home/anthony/Desktop/Skorz show b329139:src/video-frame.mjs > app/scantron/video-frame.mjs
```

(Do NOT copy Skorz `grade.mjs` / `export.mjs` / `storage.mjs`.)

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/video-frame.test.mjs tests/scantron-review.test.mjs tests/scantron.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/scantron tests/scantron.test.mjs tests/scantron-review.test.mjs tests/video-frame.test.mjs
git commit -m "feat(scan): port Skorz OMR modules from b329139 (local-only)"
```
### Task 4: Main/Preload IPC + Narrow Camera/CSP (A2/A3 wiring)

**Files:**
- Modify: `app/electron/main.mjs`
- Modify: `app/electron/preload.cjs`
- Modify: `app/electron/renderer.html` (CSP meta only in this task)

**Interfaces:**
- Consumes: `sms/worksheet-store.mjs` (`importPedalionWorksheets`, `listWorksheets`, `listQuestionResults`, `recordQuestionResults`, `getWorksheet`), existing `store`/`db`/`ACTOR`/`can`.
- Produces IPC channels (server-side role checked, `scrubFinance` on returns):
  - `sms:importWorksheets` -> opens file dialog (json), reads assignments+keys JSON shape, imports via store, returns `{canceled|imported,skipped,errors,worksheets}`.
  - `sms:getWorksheets` -> `{ worksheets }`.
  - `sms:getQuestionResults` ({ worksheet_id }) -> `{ question_results }`.
  - `sms:recordQuestionResults` ({ worksheet_id, student_id, subject_id, term, results:[{question_id,correct,points_awarded,points_possible,response}] }) -> validates worksheet exists, records rows with actor uid; returns `{ written }`.

- [ ] **Step 1: Write the failing test (contract-level, node:test)**

Create `tests/worksheet-ipc-contract.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('main registers worksheet IPC and narrow media permission', () => {
  const main = fs.readFileSync(new URL('../app/electron/main.mjs', import.meta.url), 'utf8');
  assert.match(main, /sms:importWorksheets/);
  assert.match(main, /sms:getWorksheets/);
  assert.match(main, /sms:getQuestionResults/);
  assert.match(main, /sms:recordQuestionResults/);
  assert.match(main, /permission\s*===\s*'media'/);
  assert.doesNotMatch(main, /setPermissionRequestHandler\(\(_wc, _perm, cb\) => cb\(false\)\)/);
});
test('preload exposes worksheet channels', () => {
  const pre = fs.readFileSync(new URL('../app/electron/preload.cjs', import.meta.url), 'utf8');
  for (const ch of ['importWorksheets','getWorksheets','getQuestionResults','recordQuestionResults']) assert.match(pre, new RegExp(ch));
});
test('renderer CSP allows local blob media/img but keeps connect-src none', () => {
  const html = fs.readFileSync(new URL('../app/electron/renderer.html', import.meta.url), 'utf8');
  assert.match(html, /media-src\s+'self'\s+blob:/);
  assert.match(html, /img-src\s+'self'\s+data:\s+blob:/);
  assert.match(html, /connect-src\s+'none'/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/worksheet-ipc-contract.test.mjs`
Expected: FAIL (channels/permission/CSP not present)

- [ ] **Step 3: Implement main/preload/CSP changes**

In `app/electron/main.mjs`:
- add imports: `import { importPedalionWorksheets, listWorksheets, listQuestionResults, recordQuestionResults, getWorksheet } from '../../sms/worksheet-store.mjs';`
- change permission handler to allow ONLY `media`:
```js
session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
  cb(permission === 'media');
});
```
- add IPC handlers (all `can`-guarded, use `ACTOR`, wrap returns with `scrubFinance`, validate inputs):
  - `sms:getWorksheets`: require admin/teacher read (`analytics.read` or `grade.read` equivalent; reuse `grade.read`), return `{ worksheets: await listWorksheets(db) }`.
  - `sms:getQuestionResults`: require `grade.read`, validate `worksheet_id` string, return `{ question_results: await listQuestionResults(db, { worksheet_id }) }`.
  - `sms:recordQuestionResults`: require `grade.submit`, validate worksheet exists, validate `student_id` string and `results` array of `{question_id,correct,points_awarded,points_possible,response?}`, call `recordQuestionResults(db, rows, { now: () => new Date().toISOString(), graded_by: ACTOR.uid })`.
  - `sms:importWorksheets`: require `import.write`/admin (match existing import guard), `dialog.showOpenDialog` for one JSON file (or two? simplest: accept one `.json` that is either a Pedalion `english_assignments.json` file plus a sibling `answer_keys.json` path arg, OR a combined `{assignments, answerKeys}`; implement: open assignments json, then answer_keys json) — **implementation note:** use two open dialogs sequentially (assignments then answer keys) with clear titles; if canceled return `{canceled:true}`; parse JSON, call `importPedalionWorksheets`; no overwrite.

In `app/electron/preload.cjs` expose:
```js
  importWorksheets: () => ipcRenderer.invoke('sms:importWorksheets'),
  getWorksheets: () => ipcRenderer.invoke('sms:getWorksheets'),
  getQuestionResults: (args) => ipcRenderer.invoke('sms:getQuestionResults', args || {}),
  recordQuestionResults: (data) => ipcRenderer.invoke('sms:recordQuestionResults', data || {}),
```

In `app/electron/renderer.html` update CSP meta to:
```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'" />
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/worksheet-ipc-contract.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/electron/main.mjs app/electron/preload.cjs app/electron/renderer.html tests/worksheet-ipc-contract.test.mjs
git commit -m "feat(scan): add worksheet IPC and narrow media/blob CSP"
```
### Task 5: Scan Tab UI + Confirmed Grade/Result Writes (A2/A3)

**Files:**
- Modify: `app/electron/renderer.html`
- Modify: `app/electron/renderer.js`
- Modify: `app/electron/style.css`
- Create: `app/scantron/scantron-reader.mjs` (browser OMR bridge, adapted from Skorz `b329139:web/scantron-reader.mjs`)

**Interfaces:**
- Consumes: `window.sms.getWorksheets()`, `window.sms.getQuestionResults()`, `window.sms.recordQuestionResults()`, `window.sms.submitGrade()`, existing `state.classes/students/grades`/`refresh()`/`escapeHtml()`/`showError()`.
- Produces: a working Scan panel where confirm is blocked until no `__unreviewed__` and required selections exist; confirm calls `sms:submitGrade` (PASMS authority) then `sms:recordQuestionResults`.

- [ ] **Step 1: Write the failing UI contract test**

Create `tests/scan-ui-contract.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('renderer includes Scan tab and roster/worksheet/review controls', () => {
  const html = fs.readFileSync(new URL('../app/electron/renderer.html', import.meta.url), 'utf8');
  for (const id of ['data-tab="scan"', 'id="scan"', 'id="scanClass"', 'id="scanStudent"', 'id="scanWorksheet"', 'id="scanImage"', 'id="scanVideo"', 'id="scanConfirm"', 'id="scanReviewBody"']) {
    assert.match(html, new RegExp(id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});
test('renderer wires scan flow to submitGrade + recordQuestionResults', () => {
  const js = fs.readFileSync(new URL('../app/electron/renderer.js', import.meta.url), 'utf8');
  assert.match(js, /recordQuestionResults/);
  assert.match(js, /submitGrade/);
  assert.match(js, /__unreviewed__/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/scan-ui-contract.test.mjs`
Expected: FAIL

- [ ] **Step 3: Add Scan tab markup (`renderer.html`)**

- Add nav button: `<button class="tab" data-tab="scan">Scan</button>` (after Gradebook/Grades is fine; keep existing tabs).
- Add panel:

```html
<section id="scan" class="panel" hidden aria-labelledby="scan-h">
  <h2 id="scan-h">Scan worksheet (local OMR)</h2>
  <p class="muted">Pick roster student + worksheet. Photo/video is read locally; uncertain marks require review. Confirm writes grade via PASMS grading authority and records per-question results. No cloud, no auto-confirm.</p>
  <div class="grid2">
    <label>Class <select id="scanClass"></select></label>
    <label>Student (roster) <select id="scanStudent"></select></label>
    <label>Worksheet (ID) <select id="scanWorksheet"></select></label>
    <label>Subject ID <input id="scanSubject" placeholder="english" /></label>
    <label>Term <input id="scanTerm" placeholder="T1" /></label>
    <label>Captured image <input id="scanImage" type="file" accept="image/*" /></label>
    <label>Captured video <input id="scanVideo" type="file" accept="video/*" /></label>
  </div>
  <div class="actions">
    <button id="scanLoad" type="button">Load worksheets</button>
    <button id="scanRead" type="button">Read sheet (local)</button>
    <button id="scanConfirm" type="button" class="primary">Confirm & save grade</button>
  </div>
  <p id="scanMsg" class="muted" role="status" aria-live="polite"></p>
  <div class="table-wrap"><table class="table"><caption>Scan review</caption><thead><tr><th>Q</th><th>Detected</th><th>Key</th><th>Correct</th><th>Points</th><th>Needs review</th></tr></thead><tbody id="scanReviewBody"></tbody></table></div>
</section>
```

- [ ] **Step 4: Add browser OMR bridge**

Copy/adapt from Skorz `b329139:web/scantron-reader.mjs` to `app/scantron/scantron-reader.mjs`. Keep it local-only (canvas). It should export `readImageFile(file, questionIds)` and `readVideoFile(file, questionIds, { maxFrames })` returning per-question readings using `scantron.mjs`/`video-frame.mjs`. (Use the Skorz implementation as the base; adjust import paths to `./scantron.mjs` and `./video-frame.mjs`.)

- [ ] **Step 5: Implement Scan flow in `renderer.js`**

Add state: `let scanState = { worksheet: null, readings: {}, review: [] };`

Functions (concrete names/signatures):
- `async function refreshScanWorksheets()` -> calls `window.sms.getWorksheets()`, fills `#scanWorksheet` (option value=`worksheet_id`, label=`${worksheet_id} — ${grade} ${topic}` escaped).
- `function fillScanRoster()` -> fills `#scanClass` from `state.classes`; on class change fills `#scanStudent` from class `student_ids` mapped to known students (fallback to id). No free-text.
- `function currentWorksheet()` -> lookup selected worksheet from loaded list.
- `function renderScanReview()` -> renders `scanState.review` rows; disables confirm when any `needsReview` or missing required selection.
- `async function readScanSheet()` -> loads worksheet answer key/questions; reads image or video (image preferred if present) via `scantron-reader.mjs`; builds review via `mapScantronReadingToQuestion` for each `question_id`; stores in `scanState`; renders.
- `async function confirmScan()` -> hard-guard: require class, student, worksheet, all reviewed (no `__unreviewed__`/needsReview), numeric points; compute `score_percent = (earned/total)*100`; call `window.sms.submitGrade({ student_id, class_id, subject_id, term, score_percent })` (NO letter/passed/level); then call `window.sms.recordQuestionResults({ worksheet_id, student_id, subject_id, term, results })`; show success; `await refresh()`.

Wire events: tab click loads worksheets; `#scanLoad` click; `#scanClass` change; `#scanRead` click; `#scanConfirm` click. On init call `fillScanRoster()` and refresh worksheets when Scan tab opened.

- [ ] **Step 6: Minimal styles (`style.css`)**

Add small rules for `#scanReviewBody .needs-review` (warn color) and keep layout consistent with existing `.grid2/.table/.actions`.

- [ ] **Step 7: Run tests**

Run: `node --test tests/scan-ui-contract.test.mjs tests/worksheet-ipc-contract.test.mjs`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add app/electron/renderer.html app/electron/renderer.js app/electron/style.css app/scantron/scantron-reader.mjs tests/scan-ui-contract.test.mjs
git commit -m "feat(scan): add Scan tab with roster-first review/confirm flow"
```
### Task 6: Analytics UI for Question-Miss Stats (A4)

**Files:**
- Modify: `app/electron/renderer.html`
- Modify: `app/electron/renderer.js`
- Modify: `app/electron/main.mjs` (extend `sms:getAnalytics` to optionally include `questionMissStats` when `worksheet_id` passed)

**Interfaces:**
- Consumes: `sms:getQuestionResults` / `sms:getAnalytics` + `questionMissStats`.
- Produces: Analytics panel control to pick a worksheet and a miss-stats table (question, missed, total, miss_rate) highlighting the worst row.

- [ ] **Step 1: Write the failing test**

Extend `tests/worksheet-ipc-contract.test.mjs` (or create `tests/analytics-miss-contract.test.mjs`):

```js
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
test('analytics panel has worksheet miss-stats controls', () => {
  const html = fs.readFileSync(new URL('../app/electron/renderer.html', import.meta.url), 'utf8');
  assert.match(html, /id="analyticsWorksheet"/);
  assert.match(html, /id="questionMissBody"/);
});
test('renderer computes/renders miss stats', () => {
  const js = fs.readFileSync(new URL('../app/electron/renderer.js', import.meta.url), 'utf8');
  assert.match(js, /questionMiss|miss_rate/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/analytics-miss-contract.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implement**

- `renderer.html`: in Analytics section add a row: `<label>Worksheet for miss stats <select id="analyticsWorksheet"></select></label> <button id="loadMissStats" type="button">Load miss stats</button>` and a table `<tbody id="questionMissBody">`.
- `main.mjs` `sms:getAnalytics`: if `args.worksheet_id` is a non-empty string, read question_results for it and include `questionMissStats: questionMissStats(rows,{worksheet_id: args.worksheet_id})` (import `questionMissStats` from `../analytics.mjs`). Keep existing return fields.
- `renderer.js`: when analytics tab opens / button clicked, load worksheets into `#analyticsWorksheet` (reuse `getWorksheets`), fetch `getQuestionResults` or `getAnalytics` with `worksheet_id`, compute via local fallback only if needed but prefer server-returned `questionMissStats`; render rows; mark max miss_rate row with a class. No student names.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/analytics-miss-contract.test.mjs tests/analytics.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/electron/renderer.html app/electron/renderer.js app/electron/main.mjs tests/analytics-miss-contract.test.mjs
git commit -m "feat(analytics): show per-worksheet question miss stats"
```
### Task 7: Pedalion Import Wiring + End-to-End Verification (A5)

**Files:**
- Modify: `app/electron/main.mjs` (only if import dialog/shape handling needs adjustment)
- Modify: `tests/worksheet-store.test.mjs` (add real-shape fixture test)
- Test: `tests/worksheet-store.test.mjs`

**Interfaces:**
- Consumes: real Pedalion files `/home/anthony/Desktop/Edtech Products/assignments_complete/english_assignments.json` and `answer_keys.json`.
- Produces: `sms:importWorksheets` imports 110 worksheets as `100001`–`100110`, idempotent re-run.

- [ ] **Step 1: Write the failing test (real-shape tolerant)**

Add to `tests/worksheet-store.test.mjs`:

```js
test('importPedalionWorksheets accepts manifest-shaped items (assignment_number/filename/questions) and maps answer_keys by worksheet', async () => {
  const db = await createLocalFirestore('');
  const assignments = { items: [{ assignment_number: 7, filename: 'Grade_2_X_Worksheet.docx', grade: 'Grade 2', topic: 'X', questions: { q1:{type:'multiple_choice',text:'t',options:['a','b']}, q2:{type:'short_answer',text:'t'}, q3:{type:'matching',text:'t'}, q4:{type:'ordering',text:'t'}, q5:{type:'fill_in_blank',text:'t'} } }] };
  const answerKeys = { items: [{ worksheet: 'Grade_2_X_Worksheet.docx', answers: { q1:'B',q2:'x',q3:'1-a',q4:'1,2',q5:'x' } }] };
  const r = await importPedalionWorksheets(db, { assignments, answerKeys });
  assert.equal(r.worksheets[0].worksheet_id, '100007');
  assert.equal(r.worksheets[0].answer_key.q1.bubble, 'B');
});
```

- [ ] **Step 2: Run test to verify it passes/fails as needed**

Run: `node --test tests/worksheet-store.test.mjs`
Expected: PASS with Task 1 implementation; if not, adjust normalization (no behavior change to IDs).

- [ ] **Step 3: Manual/CLI smoke for real import (local, no secrets)**

Run:

```bash
node --input-type=module -e "import {createLocalFirestore} from './app/local-firestore.mjs'; import {importPedalionWorksheets} from './sms/worksheet-store.mjs'; import fs from 'node:fs'; const db=await createLocalFirestore(''); const assignments=JSON.parse(fs.readFileSync('/home/anthony/Desktop/Edtech Products/assignments_complete/english_assignments.json','utf8')); const answerKeys=JSON.parse(fs.readFileSync('/home/anthony/Desktop/Edtech Products/assignments_complete/answer_keys.json','utf8')); const r=await importPedalionWorksheets(db,{assignments,answerKeys}); console.log(r.imported, r.skipped, r.errors.length, r.worksheets[0]?.worksheet_id, r.worksheets.at(-1)?.worksheet_id);"
```

Expected: `110 0 0 100001 100110` (or equivalent count/IDs matching the real files).

- [ ] **Step 4: Run focused test suite**

Run: `node --test tests/worksheet-store.test.mjs tests/analytics.test.mjs tests/scantron.test.mjs tests/scantron-review.test.mjs tests/video-frame.test.mjs tests/worksheet-ipc-contract.test.mjs tests/scan-ui-contract.test.mjs tests/analytics-miss-contract.test.mjs`
Expected: PASS

- [ ] **Step 5: Run full test suite**

Run: `node --test tests/*.test.mjs`
Expected: PASS (same baseline as HEAD on this worktree; if environment-missing deps appear, use the existing node_modules symlink already present).

- [ ] **Step 6: Commit**

```bash
git add sms/worksheet-store.mjs tests/worksheet-store.test.mjs
git commit -m "test(worksheets): cover Pedalion-shaped import and real 100001-100110 seeding"
```

## Self-Review Notes

- Spec coverage: worksheet registry+IDs (Task 1/7), question_results (Task 1), questionMissStats (Task 2) + Analytics UI (Task 6), Scan tab + roster-first + confirm gate + submitGrade authority + recordQuestionResults (Tasks 4/5), OMR port from b329139 (Task 3), narrow camera/CSP (Task 4), Pedalion import idempotent (Tasks 1/4/7).
- No silent overwrite: `putWorksheet` skips existing; import counts skipped. Question-result writes use deterministic id (explicit upsert for same student/worksheet/question) — document as intended update-on-regrade, not silent duplicate.
- Authority: Scan confirm calls `sms:submitGrade` only; no `gradeFromRaw` import.
- Review Focus tests: uncertain => `__unreviewed__` (Task 3), IPC/CSP contract (Task 4), UI confirms/records via submitGrade+recordQuestionResults and checks `__unreviewed__` (Task 5), miss-stats aggregation (Task 2).
- Not building in dirty main worktree; worktree based on HEAD.

## Execution Handoff

Plan saved. After Anthony reviews, execute with **subagent-driven development** in this worktree (`/tmp/opencode/pasms-skorz-a1`, branch `skorz-scan-a1`) because tasks are mostly independent but touch shared Electron files in Tasks 4-6 (needs careful sequencing). Recommended: execute in-session (executing-plans style) given shared renderer/main files and need for tight verification; or subagent per task with review gates.
