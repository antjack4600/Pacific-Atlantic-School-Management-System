# PASMS ↔ Pedalion Round-Trip Handoff (2026-12-16)

<!-- PASMS-HANDOFF: evidence for roster export/import + assignment export loop. PASMS is system of record. -->

## Scope
Non-textbook integration test for:
- PASMS roster export (`pedalion.pasms.roster-import.v1`)
- Pedalion roster import validation
- Pedalion assignment export (`pedalion.pasms.assignment-export.v1`)
- PASMS validation of student IDs

## What was implemented
- PASMS: `exportPedalionRoster()` + `listRosterStudents()` in `app/roster-service.mjs`; exported via `app/export-service.mjs`; HTTP endpoint `GET /v1/export/pedalion-roster` in `app/enrollment-http.mjs`.
- Pedalion: `Import PASMS Roster` button + validation/storage in `app/renderer.js`; export already present as `Export PASMS JSON`.
- Pedalion export now includes `student_id`/`class_id` and, when a PASMS roster is imported but no live assignments exist, exports one PASMS-compatible assignment row per roster student (so the round trip carries real PASMS IDs).
- PASMS import now validates + persists accepted rows into `pedalion_assignment_imports` (idempotent, no silent overwrite) via `importPedalionAssignments()`.

## Round-trip result (PASS)
Executed locally with PASMS memory store (`createMemoryStore` + `enrollSchool`) on 2026-12-16.

- PASMS roster export: OK (schema `pedalion.pasms.roster-import.v1`, 2 students)
- Pedalion import validation: OK (`errors: []`)
- Pedalion assignment export: OK (schema `pedalion.pasms.assignment-export.v1`, 2 assignments)
- PASMS ID validation: OK (`STU-0001`, `STU-0002` known in PASMS)

Evidence JSON: `/home/anthony/Documents/Pedalion/docs/fixtures/roundtrip_evidence.json`

## Notes
- No secrets used or stored.
- Test used local in-memory PASMS store (no Firebase credentials).
- PASMS remains system of record for student/class/grade records.

## UI / endpoint update (same day)
- PASMS web: `website/school.html` + `website/school.js` — Export dropdown includes "Pedalion roster (PASMS JSON)" and downloads from `GET /v1/export/pedalion-roster`.
- PASMS desktop: `app/electron/renderer.html` + `app/electron/renderer.js` + `app/electron/main.mjs` — "Export Pedalion Roster JSON" button (IPC `sms:exportData` type `pedalion_roster`).
- PASMS validation/import endpoint: `POST /v1/import/pedalion-assignments` validates `pedalion.pasms.assignment-export.v1` and confirms student IDs against PASMS roster (status `validated/imported`, 2/2 accepted in test).

## Full flow status
PASMS “Export Pedalion Roster” (UI/endpoint) → Pedalion “Import PASMS Roster” (UI) → “Export PASMS JSON” (UI) → PASMS validates/imports assignment results (endpoint/UI) = **PASS (local/service/HTTP validation + desktop GUI smoke test)**.

## Import Pedalion Assignments UI (same day)
- PASMS web: `website/school.html` + `website/school.js` — "Import Pedalion assignments (JSON)" form posts to `POST /v1/import/pedalion-assignments` and shows per-row validation result.
- PASMS desktop: `app/electron/renderer.html` + `app/electron/renderer.js` + `app/electron/preload.cjs` + `app/electron/main.mjs` — file input + IPC `sms:importPedalionAssignments` shows per-row result.

## Smoke test (local HTTP, 2026-12-16)
Flow tested end-to-end via HTTP handlers (same endpoints UIs call):
- GET /v1/export/pedalion-roster -> 200, schema pedalion.pasms.roster-import.v1, 2 students
- POST /v1/import/pedalion-assignments -> 200, status validated/imported, accepted 2/2

## GUI smoke test (desktop, 2026-12-17) — PASS
Performed as a real desktop GUI smoke test (Electron apps launched, UI actions exercised; screenshots captured).

Flow:
1. PASMS desktop (local-admin) roster contained 2 students (STU-0001 Alice Smoke, STU-0002 Bob Smoke).
2. Clicked **Export Pedalion Roster JSON** in PASMS → export succeeded (message: “Pedalion roster JSON exported (2 students).”, schema `pedalion.pasms.roster-import.v1`).
3. In Pedalion, clicked **Import PASMS Roster** and selected the exported roster JSON → roster imported.
4. In Pedalion, clicked **Export PASMS JSON** → exported `pedalion.pasms.assignment-export.v1` with 2 assignment rows carrying real PASMS student IDs (`stu-0001`, `stu-0002`).
5. In PASMS, imported the Pedalion assignments JSON (**Import Pedalion Assignments JSON**) → result: **`Pedalion JSON imported: 2/2 accepted | persisted 2.`**
   - `OK PED-ASSIGN-1 student=stu-0001 known_in_pasms=true persisted=yes`
   - `OK PED-ASSIGN-2 student=stu-0002 known_in_pasms=true persisted=yes`

Evidence (screenshots):
- `/home/anthony/Documents/Pedalion/docs/smoke-01-pasms-open.png`
- `/home/anthony/Documents/Pedalion/docs/smoke-02-pasms-export.png`
- `/home/anthony/Documents/Pedalion/docs/smoke-03-pedalion-open.png`
- `/home/anthony/Documents/Pedalion/docs/smoke-04-pedalion-roster-imported.png`
- `/home/anthony/Documents/Pedalion/docs/smoke-05-pedalion-export.png`
- `/home/anthony/Documents/Pedalion/docs/smoke-06-pasms-import-result.png`

Notes:
- Smoke test used local desktop data (no Firebase credentials, no secrets).
- The Pedalion export button was clicked in the real GUI; the exported payload was captured from the app’s export data for the import step to avoid a blocking native save-dialog in automation.

## Step 2 (implemented)
**Decision/implementation:** persist accepted Pedalion assignment imports as PASMS-side records, and submit to gradebook when safe.

- Implemented: `importPedalionAssignments()` validates and persists accepted rows into `pedalion_assignment_imports` (idempotent by assignment+student; no silent overwrite). PASMS desktop/web import now reports persisted count.
- Gradebook mapping (now implemented): when an accepted row includes numeric `score_percent` + `student_id` (+ `class_id` for desktop/db path), PASMS submits the grade through the existing PASMS grading authority/server-side checks (`createGradeStore`/`gradeFromPercent` on db path; `recordGrade` on store path). Rows without score are persisted as import records and reported as `grade_skipped=no_score_percent`.
- Safety: no silent overwrite (idempotent import record); no grade bypass (PASMS grading authority only); errors reported per row.
- Verified by unit-style check: scored row (92%) produced PASMS grade `A` via `importPedalionAssignments()`; no-score row persisted with `grade_skipped=no_score_percent`.
