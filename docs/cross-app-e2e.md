# Real Cross-App E2E Checklist

## Scope
Verify one shared printed/worksheet ID across **Class Glasses + confirmed Skorz + linked Pedalion + PASMS**, preserving **gradebook + per-question + feedback + no duplicate + shared `worksheet_id` + `external_ref_id`**, without modifying other apps or reading secrets. Synthetic contract test `tests/cross-app-e2e.test.mjs` verifies PASMS wiring; **it is not real-app E2E.**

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
cd /tmp/opencode/pasms-logo-attendance
node --test tests/cross-app-e2e.test.mjs   # synthetic contract only
node --test tests/*.test.mjs               # full PASMS regression
npm run dist
SMOKE=1 release/linux-unpacked/pacific-atlantic-school-management-system --no-sandbox
```
Real E2E additionally requires concrete artifacts + actual IPC calls; no actual artifacts currently found on disk. **Pedalion `assignments_complete`, `assignments`, `Edtech Products`, `PedalionApp`, `Skorz/exports`, Class Glasses saved workspace checked; not claiming real verification.** No other apps modified.
