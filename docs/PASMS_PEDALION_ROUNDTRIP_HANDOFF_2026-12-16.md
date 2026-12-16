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
- PASMS validation/import endpoint: `POST /v1/import/pedalion-assignments` validates `pedalion.pasms.assignment-export.v1` and confirms student IDs against PASMS roster (status `validated`, 2/2 accepted in test).

## Full flow status
PASMS “Export Pedalion Roster” (UI/endpoint) → Pedalion “Import PASMS Roster” (UI) → “Export PASMS JSON” (UI) → PASMS validates/imports assignment results (endpoint) = **PASS (local/service/HTTP validation)**.

## Import Pedalion Assignments UI (same day)
- PASMS web: `website/school.html` + `website/school.js` — "Import Pedalion assignments (JSON)" form posts to `POST /v1/import/pedalion-assignments` and shows per-row validation result.
- PASMS desktop: `app/electron/renderer.html` + `app/electron/renderer.js` + `app/electron/preload.cjs` + `app/electron/main.mjs` — file input + IPC `sms:importPedalionAssignments` shows per-row result.

## Smoke test (local HTTP, 2026-12-16)
Flow tested end-to-end via HTTP handlers (same endpoints UIs call):
- GET /v1/export/pedalion-roster -> 200, schema pedalion.pasms.roster-import.v1, 2 students
- POST /v1/import/pedalion-assignments -> 200, status validated, accepted 2/2

GUI click-through: not performed in this headless session; UI wiring and endpoint behavior verified.
