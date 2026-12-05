# Design: Skorz Scan Tab + Pedalion Worksheet DB + Question-Miss Stats (Approach A)

Date: 2026-12-05
Status: **APPROVED by Anthony (2026-12-05: "approve + build on HEAD + 6-digit IDs + ignore assignment-form")**
Chosen approach: **A — embed Skorz into PASMS** (Anthony, 2026-12-04/05)

## 1. Goal

Make PASMS the one-stop shop for school admin by adding a **Scan** tab that grades
printed worksheets, while storing **Pedalion worksheets + answer keys** in the PASMS
database under a **single worksheet ID shared by PASMS, Pedalion, and Skorz**, and
surfacing **per-question miss statistics** ("how many students missed question N") in
the PASMS stats component.

Three products, one database, one grading authority:

| Component | Role after this design |
|---|---|
| **PASMS** | System of record: students, classes, grades, **worksheets + answer keys**, **question results + stats**. Owns the grading authority. |
| **Skorz** | Capture/OMR/review engine, **ported into PASMS as the Scan tab**. Standalone Skorz repo remains as reference + its own desktop app. |
| **Pedalion** | Worksheet generator. Emits worksheets with the shared `worksheet_id`; its answer keys are imported into PASMS. |

**Rule change noted (Anthony, 2026-12-05):** the earlier "no Pedalion wording /
not connected to Pedalion" rule is **superseded for integration**: Pedalion worksheets
and answer keys now deliberately live in the PASMS database. PASMS is still not
*branded* as Pedalion.

## 2. Data model (new)

### 2.1 `/worksheets` — shared worksheet registry (new top-level collection)

```js
{
  worksheet_id: '100042',        // UNIQUE NUMBER, shared by PASMS/Pedalion/Skorz
  source: 'pedalion' | 'skorz' | 'pasms',
  grade: 'Pre-K' | ... | 'Grade 10',
  subject_id: 'english',
  topic: 'Action Verbs',
  question_ids: ['q1','q2','q3','q4','q5'],
  questions: { q1: { type, text, options? }, ... },   // rendered/printed content
  answer_key: { q1: { answer | bubble, points }, ... }, // answer sheet lives HERE
  points_per_question: { q1: 20, ... },
  total_points: 100,
  created_at, created_by
}
```

- **Minting decision (recommendation):** PASMS mints `worksheet_id` as a 6-digit
  numeric string (first import seeds `100001`–`100110` for the 110 existing English
  worksheets). Uniqueness enforced by the store. Pedalion **prints** the ID on future
  worksheets so paper can be matched back; Skorz only references it.
- **Answer sheet from Pedalion** (`answer_keys.json`) imports into `answer_key` —
  grading uses the stored key, never a re-typed one.
- Reads: teacher/admin. Writes: admin/import. (Students/parents must never see keys.)

### 2.2 `/question_results` — per-question outcomes (new top-level collection)

The current grade doc is **ruled** (`isValidGrade`, no class_id, no per-question
detail) and must stay that way. Per-question data therefore lives beside it:

```js
{
  worksheet_id: '100042',
  student_id: 'S001',
  question_id: 'q3',
  correct: false,
  points_awarded: 12, points_possible: 20,
  response: 'Wake up, Put on shoes, Eat breakfast',  // optional
  subject_id, term, graded_by, graded_at
}
```

- Written in the **same confirm step** as `sms:submitGrade` (all-or-nothing intent;
  grade write remains authoritative if the two ever conflict — stats are derived data).
- 5 questions × N students per worksheet → small, bounded docs.

### 2.3 Stats component (existing analytics tab, new function)

New pure function in `app/analytics.mjs` (the PASMS stats/analytics module):

```js
questionMissStats(question_results, { worksheet_id }) ->
  [{ question_id, missed_count, total_count, miss_rate }]
// missed_count = students where correct === false (distinct student_id per question)
```

Rendered in the analytics/stats view: pick worksheet → per-question miss bars,
worst question highlighted. **No student names in aggregate view** (privacy posture
already used by `studentPercentile`).

## 3. Scan tab (port of Skorz, Approach A)

### Flow
1. Teacher opens **Scan** tab → picks **class → student from roster** (identity is a
   PASMS `student_id`, never a typed name — fixes the Skorz free-text mismatch).
2. Picks **worksheet** by `worksheet_id` (search by topic/grade); answer key loads
   from `/worksheets`.
3. Capture photo/video (Skorz capture logic; local OMR reads printed Skorz sheet).
4. Review UI: detections prefilled, `__unreviewed__` blocks confirm (Skorz gate).
5. Teacher confirms → **one action, two writes**:
   - `sms:submitGrade` → PASMS `gradeFromPercent` **re-derives** letter/passed/level
     (Skorz `gradeFromRaw` is display-only inside PASMS; 2dp vs 1dp conflict resolved
     in PASMS's favour — single authority rule).
   - `/question_results` rows (one per question).
6. Later: stats component shows miss counts for that worksheet.

### What gets ported (from Skorz @ `b329139`, NOT the broken working copy)
- `src/scantron-layout.mjs`, `src/scantron.mjs`, `src/scantron-review.mjs`,
  `src/video-frame.mjs` → PASMS `app/` (pure modules, keep tests)
- `web/scantron-reader.mjs` → PASMS renderer asset
- Capture + review UI fragments → PASMS `renderer.html`/`renderer.js` as a tab
  (vanilla JS, existing `data-tab` pattern, `escapeHtml`/`textContent` only)
- Skorz tests `video-frame.test.mjs`, `review-mapping.test.mjs`, `scantron.test.mjs`
  → PASMS `tests/`

### What is NOT ported
- Skorz `gradeFromRaw` (PASMS `gradeFromPercent` wins), Skorz xlsx/txt writers
  (PASMS `gradebook-export` already covers export), Skorz draft stores
  (PASMS `local-firestore` wins).

### Required narrow security exceptions (main.mjs + CSP)
PASMS currently **denies all permissions** and its CSP has `img-src 'self' data:`,
`connect-src 'none'`. Capture needs exactly two changes, nothing wider:
1. `setPermissionRequestHandler`: allow **only `media`** (camera) — still deny
   mic/geolocation/notifications/everything else.
2. CSP meta: add `media-src blob:` (video element) and `img-src` + ` blob:`
   (captured-frame preview). **`connect-src 'none'` stays** — OMR is local, no
   network. `will-navigate` block, `setWindowOpenHandler` deny, sandbox,
   contextIsolation all unchanged.

## 4. Pedalion import path

`Pedalion → PASMS`: one-time/periodic import of `english_assignments.json` +
`answer_keys.json` (source files: `/home/anthony/Desktop/Edtech Products/assignments_complete/`).
- Reuses PASMS `importSpreadsheet`-style IPC pattern (new `sms:importWorksheets`).
- Assigns `worksheet_id`s on first import; re-import is idempotent (skip existing IDs).
- The **other live session's** `pedalion_to_skorz_converter.py` and Skorz
  `assignment-form` Pedalion import become unnecessary for PASMS grading (PASMS reads
  Pedalion JSON directly); they remain valid for standalone Skorz.

## 5. Phases (for the implementation plan)

| Phase | Content | Done when |
|---|---|---|
| **A1** | `/worksheets` + `/question_results` stores, validation, `questionMissStats`, tests | `node --test` green |
| **A2** | Scan tab shell + camera/CSP exceptions + roster-first flow | manual smoke: tab opens, camera prompt only for video |
| **A3** | OMR port + review/confirm gate → `submitGrade` + `question_results` | E2E: photo → confirmed grade in gradebook + question rows |
| **A4** | Stats view: miss counts per worksheet/question in analytics tab | widget shows worst question |
| **A5** | Pedalion JSON import with shared IDs (110 worksheets) | registry seeded, idempotent re-import |

## 6. Risks / open items (need Anthony's call)

1. **PASMS working tree is mid-rollback** (31 staged deletions, incl. `analytics.mjs`
   — the stats component this design extends — plus 2 failing roster tests at
   101/103). **Build on HEAD (`a28ec2f`) or on the rolled-back tree?** If the
   rollback is intentional and analytics stays deleted, A4's home must be chosen
   (dashboard instead?).
2. **Parallel session** (OpenCode `ses_e2749…`, PID 2549) is editing Skorz
   `web/assignment-form.*` right now (currently syntactically broken at line 338).
   Port will use committed Skorz `b329139`; those two files are left untouched.
3. **Worksheet ID format** — 6-digit numeric recommended (matches "unique ID
   number"); confirm or specify alternative.
4. Skorz standalone repo keeps working as its own app; PASMS is now the primary
   integration target. (Skorz `HANDOFF.md` updated to match.)

## 7. Non-goals (this design)

- No cloud AI/vision (local OMR only — Skorz Slice 2+ stays in Skorz).
- No auto-confirm: teacher confirmation remains mandatory before any write.
- No payment, no secrets in repo, no remote content, no changes to grading bands.
- Printed QR/barcode of `worksheet_id` on worksheets (future phase; teacher picks
  the worksheet in the UI for now).
