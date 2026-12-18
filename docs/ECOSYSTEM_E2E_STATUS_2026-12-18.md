# Ecosystem Cross-App E2E - Status (2026-12-18)

Goal: run a real PASMS <-> Pedalion <-> Skorz <-> Class Glasses end-to-end check
with `scripts/cross-app-e2e-preflight.mjs` (shared worksheet id, linked ids,
per-question results, no secrets, no `sync_pending`).

## Inventory result: real export artifacts are not on disk yet

| App | Found on this machine | Needed by the preflight |
|---|---|---|
| Class Glasses | only `src/data/default-workspace.json`; the real workspace lives in the app's localStorage (`~/.config/class-glasses`), and the export is a browser download (`src/lib/store.js` `exportWorkspace` -> `classglasses-workspace.classglasses.json`) | `CLASS_GLASSES_EXPORT` with `records[]` (studentId, classId, assessmentName, term, pointsScored, pointsPossible, worksheet_id, external_ref_id) |
| Skorz | `exports/*.xlsx` grade files only; the scan/review JSONs are produced in the app (`src/scantron-review.mjs`, `src/worksheet-loader.mjs`) | `SKORZ_SCAN`, `SKORZ_WORKSHEET` (answer_key, question_ids, points_per_question, total_points, worksheet_id), `SKORZ_REVIEW` (confirmed=true, question_results) |
| Pedalion | `docs/fixtures/pedalion_assignment_export_sample.v1.json` (sample, not real) | `PEDALION_ASSESSMENT` (student_id, class_id, school_id, pasms_user_id, assessment_name/type, subject, term, worksheet_id, external_ref_id, points_scored/possible/percent, sync_pending=false) |
| PASMS | `~/.config/Pacific Atlantic School Management System/pacific-atlantic-sms.json` has 2 real `pedalion_assignment_imports` with `worksheet_id = PED-ROSTER-CHECK-001`, but they are thin (no external_ref_id/points/sync flag) | the PASMS side importing the matching `worksheet_id` |

## Preflight run

```
node scripts/cross-app-e2e-preflight.mjs
-> { ok: false, status: "BLOCKED", missing: [
     CLASS_GLASSES_EXPORT, PEDALION_ASSESSMENT, SHARED_WORKSHEET_ID, SKORZ_REVIEW,
     SKORZ_REVIEW.confirmed=true, SKORZ_REVIEW.question_results, SKORZ_SCAN,
     SKORZ_WORKSHEET, shared worksheet_id match across Class Glasses + Skorz + Pedalion ] }
```

The checker itself is covered by `tests/cross-app-e2e.test.mjs` (passing).

## What has to happen (per app, in the app)

1. Pick ONE real worksheet that exists in Pedalion and has a matching printed sheet.
2. Pedalion: export the linked assessment JSON (contains `worksheet_id`, `external_ref_id`, linked ids, points, `sync_pending=false`).
3. Skorz: load that worksheet, scan the printed answers, review them, and export the scan + review JSON.
4. Class Glasses: import the scored grades so a record carries the same `worksheet_id`/`external_ref_id`, then export the workspace `.classglasses.json`.
5. Run:
   ```
   SHARED_WORKSHEET_ID=<id> \
   CLASS_GLASSES_EXPORT=<path> SKORZ_SCAN=<path> SKORZ_WORKSHEET=<path> SKORZ_REVIEW=<path> \
   PEDALION_ASSESSMENT=<path> \
   node scripts/cross-app-e2e-preflight.mjs
   ```
   Expect `{ ok: true, status: "READY_FOR_REAL_E2E" }`.

## Notes

- No sample is used as real; the preflight refuses incomplete shapes.
- The apps' export paths are browser/Electron downloads, so a person (or a browser session) must drive each export; there is no headless export command in the apps today.
- Possible follow-up: add a headless export command to each app so this E2E can run unattended.
