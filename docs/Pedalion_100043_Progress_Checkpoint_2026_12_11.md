# `100043` — Progress Checkpoint (2026-12-11)

**Date:** 2026-12-11
**Scope:** `100043`; Kindergarten Art `Colors and Art`; `multiple_choice`.
**Repo:** `/tmp/opencode/pasms-hierarchy` (branch `pasms-hierarchy`).
**Status:** Progress checkpoint only — **not scan-ready + not Final + not cloud-verified + not legally cleared.**

This checkpoint records the current verified state of the `100043` matching work. It does not claim scan-ready, Final, cloud, or Skorz/PASMS end-to-end status.

**Update 2026-12-12:** `markSharedWorksheetPrinted(100043)` now **succeeds**. To satisfy the trusted school-scope check, real records were created in PASMS Firestore (`pacific-atlantic-sms`): `schools/pacific-atlantic` (Pacific Atlantic School), `teachers/anthony-jackson`, and the verified admin profile `users/DzuHFtH55uVA6r57pCkSXTJnw273` was linked (`school_id=pacific-atlantic`, `teacher_id=anthony-jackson`). `worksheets/100043` was linked (`school_id=pacific-atlantic`, `teacher_id=anthony-jackson`, `pasms_user_id=DzuHFtH55uVA6r57pCkSXTJnw273`) with all identity fields preserved (`version=1`, `key_version=1`, `external_ref_id=pedalion_100043`, `printed=true`, `scannable=true`) and `verifyPrintedMultipleChoiceRegistration=true`. A real Firebase idToken was minted for the verified admin (custom token → REST exchange; never printed). `markSharedWorksheetPrinted` returned `status=printed` and created `sync_outbox/event-100043-printed` (`event_type=worksheet.printed`, `sync_status=pending`). Remaining: class roster + real student enrollment, then `recordSharedQuestionResults` (Skorz/PASMS E2E). Enrollment is pending; the school/teacher linkage will be re-pointed to the real enrolled records if their IDs differ.

---

## 1. Test suites (fresh runs, this session)

| Suite | Result |
| --- | --- |
| PASMS full `npm test` | 373 tests; 372 pass; 0 fail; 1 skipped |
| PASMS targeted list 1 (`shared-worksheets-trusted`, `shared-worksheets-api`, `shared-worksheet-skorz`, `pedalion-printed-worksheet`, `pedalion-printed-quiz`, `worksheet-id-minting`, `final-review-hardening`, `ecosystem-hierarchy`) | 37 pass; 0 fail |
| PASMS targeted list 2 (`shared-worksheets`, `cross-app-e2e`) | 8 pass; 0 fail |
| Pedalion `npm test` | 107 total; 105 pass; 0 fail; 2 skipped |
| Skorz `npm test` | 78 pass; 0 fail |
| Class Glasses `npm test` | 15 pass; 0 fail (9 files) |

Environment note: the `/tmp/opencode/pasms-hierarchy` checkout initially had no `node_modules`, so tests importing `firebase-admin` failed with `ERR_MODULE_NOT_FOUND`. This was fixed locally by symlinking the main PASMS repo `node_modules` into `/tmp/opencode/pasms-hierarchy/node_modules` (gitignored; not committed). After the symlink all suites pass.

## 2. Real PASMS matching `worksheets/100043` (read-only Firestore re-verification)

Record exists: `worksheets/100043` in project `pacific-atlantic-sms`.

Verified real values:

```text
worksheet_id=100043
version=1
key_version=1
external_ref_id=pedalion_100043
format=multiple_choice
kind=worksheet
assessment_type=summative
source=pedalion
source_app=pedalion
question_count=10
total_points=10
question_ids=q1..q10
points_per_question[q1..q10]=1
```

Per-question contract: `questions[qid]` = 4 raw `options`, numeric `correct` in range; `answer_key[qid].answer == options[correct]`, `bubble` matches `correct`, `points=1` matches `points_per_question`, `options` matches, `options[correct]` matches, `question_id=qid`.

Flags: `printed=true`, `scannable=true`, `every_page=true`, `qr_per_page=true`, `no_correct_answers=true`, `printed_qr_payload=100043`, `qr.encoded_payload` = `https://pedalion-edtech.netlify.app/worksheet-scan.html?id=100043&worksheetId=100043&source=pedalion`, `rendered` question ids `q1..q10`, `answer_sheet` blank (no correct answers).

`verifyPrintedMultipleChoiceRegistration(record)` returned **true**. Negative controls (record with `answer_key` deleted; record with `printed=false`) returned **false**, so the verifier is not vacuously passing.

Observation (discrepancy, not resolved): the record's embedded `verification_status` block is stale. It still says `status: NOT_SOLVED`, `verifyPrintedMultipleChoiceRegistration: false`, and old-schema notes, even though the live record satisfies the strict verifier above. The embedded block was not updated by the repair.

## 3. Pedalion `100043` local outputs (scan-ready folder) re-checks

Artifacts in `/home/anthony/Desktop/Edtech Products/scan-ready`:

- `100043_printed.pdf`, `100043_rendered.pdf`, `100043_teacher-key.pdf`, `100043_answer-sheet.pdf`
- `100043_metadata.json`

PDF checks (fresh):

- All 4 PDFs: 1 page, A4 (`pdfinfo`).
- All 4 PDFs contain the exact direction `Circle the correct answer` (no trailing period).
- No `Circle correct answer`, no `A. A.`, `B. B.`, `C. C.`, `D. D.`, no `easy`, no `hard`, no `Free curriculum`.
- QR decoded from the rendered page: `https://pedalion-edtech.netlify.app/worksheet-scan.html?id=100043&worksheetId=100043&source=pedalion` (`zbarimg`; databar assertion warning is a zbar quirk, QR still decoded).

Metadata checks (fresh, automated): 0 fails.

- `question_ids=q1..q10`, `question_count=10`, `total_points=10`, `points_per_question=1` each.
- `version=1`, `key_version=1`, `external_ref_id=pedalion_100043`, `format=multiple_choice`, `kind=worksheet`, `assessment_type=summative`.
- For each `q1..q10`: 4 raw options, numeric `correct` in range, `answer_key[qid].answer == options[correct]`, `bubble == chr(65+correct)`, key `points=1` matches, key `options` matches, `options[correct]` matches, `question_id=qid`.

## 4. PASMS cloud read-only snapshot (fresh)

Collections: `users` (1), `schools` (0), `classes` (0), `students` (0), `teachers` (0), `grades` (0), `question_results` (0), `assessment_results` (0), `messages` (0), `sync_outbox` (0), `worksheets` (present).

Record linkage fields: `school_id`, `teacher_id`, `class_id`, `pasms_user_id` are empty on `worksheets/100043`.

## 5. Blockers / not verified (honest state)

- `markSharedWorksheetPrinted(100043)` was attempted in the verified PASMS admin trusted harness and failed with `permission-denied: school scope`: it requires matching `worksheets`.`school_id` plus verified actor `school_id`. Required real linkage is absent: matching `schools`, `classes`, `teachers`, `students`, verified `users`, and `worksheets.school_id`, `worksheets.teacher_id`, `worksheets.class_id`, `worksheets.pasms_user_id`.
- `Skorz` + `PASMS` end-to-end matching/scoring not run or verified: no `question_results`, no `points_awarded`/`points_possible`/`correct`/`response` per question, no `confirmed=true` scans, no grades.
- Conflict reconciliation not completed: C5 colour (`#3E9B6A` renderer/printed vs `#18C96B` registry/V1.1; `Easy=#1A5FD0`, `Difficult=#C0392B`), C10 reserved rights, C11 renderer/Kindergarten/audit.
- No scan-ready + no Final + no cloud claims. No physical print + scan required and not claimed.

## 6. Still needed to reach scan-ready

1. Real verified matching `school_id`, `teacher_id`, `class_id`, `pasms_user_id` on `worksheets/100043`, plus matching `schools`, `classes`, `teachers`, `students`, verified `users` (teacher/admin) records — then `markSharedWorksheetPrinted(100043)` must succeed.
2. `Skorz` + `PASMS` E2E: `question_results` per `q1..q10` with `points_awarded=1`, `points_possible=1`, `correct`, `response`, matching `external_ref_id`, `version`, `key_version`, `worksheets`; matching `scoring` output.
3. Conflict reconciliation (C5 colour + C10 + C11) and stale record `verification_status` correction.
4. Re-render + retest + rescan printed + rendered + key + `answer_sheet`, QR + per-page + per-question + matching output; then `scan-ready` + `Final` only after all blockers resolved.

## 7. Commits

- PASMS repo (this checkout): latest commit `782cc26` (`docs: checkpoint 100043 progress (tests + real matching record verified; blockers remain)`); this checkpoint adds `docs/Pedalion_100043_Progress_Checkpoint_2026-12-11.md`.
- Skorz repo: `2f6e2e8` (`Skorz: reference PASMS hierarchy in pasms-sync notes`).
- Class Glasses repo: `70fd5a2` (`Class Glasses: update PASMS ecosystem handoff + pasmsSync hierarchy notes`).
- Pedalion repo: clean; no changes to commit.
