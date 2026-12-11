# Real Cross-App E2E Checklist

## Scope

**Canonical hierarchy:** `PASMS → Pedalion → Skorz → Class Glasses`. **PASMS first + focus point + matching + scoring + matching output; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components.**

Verify one shared printed/worksheet ID across **PASMS + linked Pedalion + confirmed Skorz + Class Glasses**, preserving **gradebook + per-question + feedback + no duplicate + shared `worksheet_id` + `external_ref_id` + matching `version` + matching `key_version` + matching `worksheets` + matching output**, without modifying other apps or reading secrets. Synthetic contract test `tests/cross-app-e2e.test.mjs` verifies PASMS wiring; **it is not real-app E2E.**

## Required real artifacts (user-provided; no secrets)
1. **Class Glasses export** `.classglasses.json` (or backup export) containing at least one real `classes`, `students`, `records`, `summaries`. At least one record needs `studentId`, `classId`, `assessmentName`, `term`, `pointsScored`, `pointsPossible`, shared `worksheet_id`, `external_ref_id`. User/data content remains local.
2. **Confirmed Skorz scan** photo/video/PDF/image output + scan review `question_results`; `__unreviewed__` absent; teacher `confirmed=true`; `student_id`, `class_id`, `teacher_id`, `subject`, `term`, `assignment_name`, `score`, `points_possible`, `scanned_at`, `external_ref_id`, `worksheet_id`, `incorrect_items`, `feedback_note`. **Stored answer key** in shared worksheet `answer_key`, not retyped; `question_ids`, `points_per_question`, `total_points`.
3. **Linked Pedalion assessment** JSON or app export with `source_app="pedalion"`, `pasms_user_id`, `student_id`, `school_id`, `class_id`, `worksheet_id`, `assessment_name`, `assessment_type`, `subject`, `term`, `points_scored`, `points_possible`, `percent`, `date_taken`, `external_ref_id`; linked `student_id` + class roster; not `sync_pending`.
4. **Shared `worksheet_id`.** Choose one real shared printed ID. Pedalion prints/emits it; Skorz references it; Class Glasses/PASMS map it. `external_ref_id` may differ per app but must not collide with an already imported `external_ref_id` for same `source_app`. No overwrite; no duplicate.

## Required verification in PASMS
- `sms:importClassGlasses` real export; result `written`; no duplicate `external_ref_id`; no overwrite.
- `sms:importSkorzScan` confirmed real scan; `worksheet_id`; `question_results`; `message`; `incorrect_items`; `feedback_note`; grade **re-derived** `letter/passed/level`; no caller-derived grade; `gradeFromPercent`.
- `sms:importPedalionScore` linked real assessment; `external_ref_id`; `student_id`; `class_id`; `worksheet_id`; score percent re-derived; no `sync_pending`.
- `sms:getAnalytics` filter `worksheet_id` + `student_id` + `class_id` + `subject_id` + `term`; `assessmentBreakdown`; `questionMissStats`; `worksheetAnalytics`; `sourceAppBreakdown`; `sharedIdentity`; `gradeCount`.
- **Gradebook:** PASMS grade for student + `score_percent` + `subject_id` + `term`, no `class_id` on persisted grade, no other field replaced, no grade `letter/passed/level` caller trust.
- **Per-question:** real `question_results`; per-question `correct`, `points_awarded`, `points_possible`, `response`; `missed_count`, `total_count`, `miss_rate`, `worstQuestion`.
- **Feedback:** student-visible PASMS `messages` `to_student_id` / `to`; subject `Assignment feedback: <assignment_name>`; `score summary`; `incorrect_items`; `corrections`; `feedback_note`; teacher/scan reference; `source_app="skorz"`; `external_ref_id`.
- **No duplicate:** re-run each import; `duplicate`, `skippedDuplicates`, `written=0`, no extra grade/question/message/assessment, no overwrite. Skorz `__unreviewed__` rejects; no auto-confirm. Pedalion no linked `student_id` / no class / no score → `sync_pending`, no invented grade.
- **Shared IDs:** `worksheet_id`, `external_ref_id`, `pasms_user_id`, `student_id`, `school_id`, `class_id`, `teacher_id`, `subject`, `term`, `assessment_name`.
- **No secrets**; no printed secret contents; no real payment.

## Commands
```sh
cd /tmp/opencode/pasms-hierarchy
node --test tests/cross-app-e2e.test.mjs   # synthetic contract only
node --test tests/*.test.mjs               # full PASMS regression
npm run dist
SMOKE=1 release/linux-unpacked/pacific-atlantic-school-management-system --no-sandbox
```
Real E2E additionally requires concrete artifacts + actual IPC calls; no actual artifacts currently found on disk. **Pedalion `assignments_complete`, `assignments`, `Edtech Products`, `PedalionApp`, `Skorz/exports`, Class Glasses saved workspace checked; not claiming real verification.** No other apps modified.

## Read-only preflight CLI
```sh
CLASS_GLASSES_EXPORT=/path/to/real.classglasses.json \
SKORZ_SCAN=/path/to/confirmed-scan.png \
SKORZ_WORKSHEET=/path/to/shared-worksheet.json \
SKORZ_REVIEW=/path/to/reviewed-question-results.json \
PEDALION_ASSESSMENT=/path/to/linked-pedalion-assessment.json \
SHARED_WORKSHEET_ID=100042 \
node scripts/cross-app-e2e-preflight.mjs
```
- `preflightCrossAppE2E(env?)` returns `{ok,status,missing,checks,shared_worksheet_id?}`.
- `BLOCKED` + names only; `READY_FOR_REAL_E2E`, **not `PASS`, not real E2E**. Run actual PASMS imports + checks separately after preflight.
- Checks real artifact existence + JSON shape + `classes/students/records/summaries`, `studentId`, `classId`, `assessmentName`, `term`, `pointsScored`, `pointsPossible`, shared `worksheet_id`, `external_ref_id`, confirmed Skorz + `question_results` + `answer_key`, no `__unreviewed__`, linked Pedalion `student_id`, `class_id`, `school_id`, `pasms_user_id`, `external_ref_id`, `assessment_name`, `assessment_type`, `subject`, `term`, `points_scored`, `points_possible`, `percent`, `sync_pending=false`, shared `worksheet_id`, no secret-like keys/private-key patterns.
- **No output of file contents, student data, answer keys, secrets, or secret values.** No writes/network/other apps. Binary scans are checked for existence, not secret scanning; confirmed review + stored key still required. `SKORZ_REVIEW` can be embedded in JSON `SKORZ_SCAN` instead of separate file.
- Without env returns `BLOCKED`, not thrown. Invalid JSON returns `BLOCKED`. No artifacts currently supplied.

## Real source check 2026-12-07
- **Correct Pedalion repo:** `/home/anthony/Desktop/Edtech Products` (not `/home/anthony/Documents/Edtech Products`). `~/Desktop/Edtech Products`, not `~/Desktop` alone, contains it.
- **Found real worksheet sources:** `assignments_complete/english_assignments.json`, `assignments_complete/answer_keys.json`. In this checkout: **70 `english_assignments` + 77 `answer_keys`**, not 110; don’t claim 110 currently. `assignments/` directories inspected; no confirmed `worksheet_id` + linked-student Pedalion *assessment*, no printed `worksheet_id`, no student result, no `external_ref_id`, no `score`, `points_scored`, `points_possible`, `percent`, `sync_pending=false`, `pasms_user_id`, `student_id`, `class_id`, `school_id`, `teacher_id`, `subject`, `term`, `assessment_type`, `date_taken` record found.
- **Source shape checked (names only, no answer contents printed):** assignment fields `id`, `grade_level`, `subject`, `title`, `description`, `points`, `pass_percent`, `question_count`, `questions`, `difficulty`; questions have `text`, `options`, `correct`, **no printed `question_id`**; `correct` is numeric; source `id`, **not `worksheet_id`**. Answer key records have `assignment_id`, `grade_level`, `title`, `answer_sheet`. **Pedalion `id` + `assignment_id` must be explicitly mapped to shared `worksheet_id`; don’t invent.** Printed worksheets can be rendered separately but aren’t a confirmed scan + score. `answer_keys.json` + `english_assignments.json` source keys aren’t automatically Skorz `answer_key` in required `{q1:{answer|bubble,points}}` shape unless an adapter verifies `options[correct]` + points; no key contents output.
- **Skorz screenshots checked:** `screenshots/*` are UI screenshots, not a verified printed scan of a shared worksheet; `exports/` stubs aren’t valid gradebook exports. **No matching shared printed scan + reviewed `question_results` + `__unreviewed__`-cleared review + stored key.** Real Class Glasses `.classglasses.json` still not found.
- Environment `CLASS_GLASSES_EXPORT`, `SKORZ_SCAN`, `SKORZ_WORKSHEET`, `SKORZ_REVIEW`, `PEDALION_ASSESSMENT`, `SHARED_WORKSHEET_ID` unset. `BLOCKED` is accurate. Partial real Pedalion worksheet sources are not full real cross-app E2E. No artifacts invented; no answer keys printed.
