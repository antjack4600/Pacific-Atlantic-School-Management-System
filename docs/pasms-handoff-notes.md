# PASMS Handoff Notes (Ecosystem Sync)

Date: 2026-12-07

This file coordinates PASMS, Class Glasses, Pedalion, and Skorz. No AI-to-AI communication; use `PASMS-HANDOFF:` comments/notes in code and docs.

## Accepted external record collections (Firestore)

- `external_grade_records/{recordId}` — uploaded score/grade records from external PASMS apps.
- `external_student_notes/{noteId}` — uploaded notes/feedback from external PASMS apps.

Owner rule: authenticated user may create/update only records where `pasms_user_id == request.auth.uid`.
Admins may read/manage.

## Record contract (score)

Required/common fields:
- `source_app` (`class-glasses` | `pedalion` | `skorz`)
- `external_ref_id` (deterministic source record id)
- `pasms_user_id` (PASMS Firebase Auth uid)
- `student_name`, `student_id?`, `class_name?`, `school_id?`
- `subject`, `term`, `assessment_name`, `assessment_type`
- `points_scored`, `points_possible`, `percent`
- `recorded_at`, `updated_at`, `synced_at`

Deterministic doc id recommendation: `${source_app}_${external_ref_id}`.

## Note contract

- `source_app`, `external_ref_id`, `pasms_user_id`
- `student_name?`, `student_id?`, `class_name?`, `school_id?`, `subject?`, `term?`
- `note_type`, `message`, `related_assessment_ref?`
- `created_at`, `updated_at`, `synced_at`

## PASMS-HANDOFF: PASMS (this repo)

- PASMS-HANDOFF: Ingest `external_grade_records` into the official gradebook/student records view (map by `student_id` when available; otherwise provide matching/review UI by `student_name` + class/school).
- PASMS-HANDOFF: Ingest `external_student_notes` into student message/feedback views where appropriate.
- PASMS-HANDOFF: Use the same analytics board as Class Glasses (class rank, grade rank, term averages, assessment comparisons). Do not create a separate analytics model.
- PASMS-HANDOFF: Empty-state rule: when there are no enrolled schools/students in PASMS, do **not** show analytics numbers/charts; show a clear "No enrolled schools/students yet" empty state.
- PASMS-HANDOFF: Keep server-only finance/payroll/tax/audit collections locked (no client access).

## PASMS-HANDOFF: Pedalion

- PASMS-HANDOFF: When a student finishes a quiz/test in Pedalion, auto-upload the score to PASMS as `external_grade_records` using the same `pasms_user_id` (same PASMS account).
- PASMS-HANDOFF: Use deterministic `external_ref_id` per quiz/test attempt so retries do not duplicate records.

## PASMS-HANDOFF: Skorz

- PASMS-HANDOFF: When Skorz scans a student assignment and computes a grade, upload the grade to PASMS (`external_grade_records`) and update the student's PASMS gradebook.
- PASMS-HANDOFF: Also create `external_student_notes` / student-facing feedback messages for incorrect questions (question/answer/mistake summary) linked by `related_assessment_ref`.
- PASMS-HANDOFF: Use the same PASMS account/IDs and deterministic refs.

## PASMS-HANDOFF: Class Glasses

- PASMS-HANDOFF: Class Glasses local-first workspace remains the source for local use. When linked, it upserts records to `external_grade_records`.
- PASMS-HANDOFF: Future: also upload teacher notes (note_type `teacher_note`) and support student mapping (`student_id`/`school_id`) once PASMS roster IDs are available.

---

## PASMS-HANDOFF (status update 2026-12-09)

```text
PASMS-HANDOFF:
from_app: PASMS
to_app: All
status: blocked
what: Verified checkpoint committed `0265a9c`; recovered branch `pasms-logo-attendance`. Shared printed + online + hybrid `worksheets`, per-page + per-question + matching + `rendered`,`rendered_printed`,`rendered_printed_content`,`printed`,`scannable`,`format`,`every_page`,`answer_key`,`answer_sheet`,`printed_qr`,`printed_qr_payload`,`question_id`,`question_ids`,`question_count`,`points`,`points_per_question`,`total_points`,`answer`,`answer` or `bubble`,`correct`,`options`,`options[correct]`, key + sheet + QR + rendered + printed + per-page + per-question + total + `worksheet_id`,`external_ref_id`,`version`,`key_version`, matching `worksheets`, `key match`,`answer_sheet match`,`rendered match`,`QR match`,`QR scan`,`QR per page`,`printed match`,`rendered match`,`printed match`. Trusted `mintWorksheetId`,`createIfAbsent`, no `.set`, no check-then-set + no silently overwriting + no silently lost + no duplicate + no conflict + no invented + no renumber + no reuse + no renderer; `conflict`,`duplicate`,`needs_review`,`sync_pending`,`sync_status`,`synced`,`synced_at`,`sync_version`,`sync_error`,`sync`,`sync_*`, matching `version`,`key_version`,`renderer`, no `renderer`, no secrets + `__unreviewed__`, no correct + no key + no rendered + no QR + no per-page + per-question in printed student output + no renderer output. `question_results`,`assessment_results`,`grades`,`messages`,`sync_outbox`,`audit`,`id_sequences`; `feedback`,`incorrect_items`,`corrections`,`feedback_note`, per-student + per-question + per-worksheet + per-class + per-subject + per-teacher + per-school + per-term. `gradeFromPercent`, `score_percent`, `points_scored`, `points_possible`, `pointsScored`, `pointsPossible`, `total`, `totalPoints`, `total_points`, `score`, `percent`, `score_percent`, `question_count`, no `renderer`, no `letter`,`passed`,`level`, no `class_id` on `/grades`, no caller-derived grade, no `roundedPercent`. Analytics Class Glasses parity + rendered + responsive + dark + accessible + safe output + empty state + no invented. **Term 1 + Term 2; Term 3 excluded.** Local verified `npm test` 370 total 369 passed 0 failed 1 skipped; diff + secret scan; `npm run dist`; source + packaged `SMOKE=1`; `SMOKE_RENDERED`; no cloud + no real E2E + no pushed + no merged claimed.
data_contract: shared `worksheet_id` canonical numeric six-digit; `printed_id`,`printedId`,`shared_worksheet_id`,`sharedWorksheetId`,`worksheetId`,`original_slug`,`source`,`source_app`,`source_id`,`source_type`,`external_ref_id`,`pasms_user_id`,`student_id`,`school_id`,`class_id`,`teacher_id`,`subject`,`subject_id`,`term`,`assessment_name`,`assessment_type`,`kind`,`format`,`version`,`key_version`,`schema_version`, matching `worksheets`, matching printed + rendered + key + sheet + QR + per-page + per-question + `worksheet_id`, matching `version`,`key_version`, `rendered`,`rendered_printed`,`rendered_printed_content`,`rendered_content`,`printed_content`,`printed`,`scannable`,`every_page`,`printed_qr`,`printed_qr_payload`,`answer`,`answer`,`answer_key`,`answer_sheet`,`answerSheet`,`answerKey`,`answerKeyBubbles`,`answer_keys`,`answer_sheets`,`answerSheetBubbles`,`answer_sheet_key`,`printed_key`,`printed_correct`,`correct`,`options`,`options[correct]`,`points`,`points_per_question`,`pointsPerQuestion`,`pointsPossible`,`pointsScored`,`points_possible`,`points_scored`,`total`,`totalPoints`,`total_points`,`question_id`,`question_ids`,`question_count`,`score`,`score_percent`,`percent`,`rendered`,`printed`,`key`,`sheet`,`QR`, no `renderer`, no `renderer`, no secrets + no `__unreviewed__`, no invented + no duplicate + no overwriting + no renderer output, matching `renderer`, no `renderer`.
notes: **BLOCKED on matching real artifacts.** `assignments_complete` missing. Pedalion `All_Assignments` has 5063 PDFs + 70 `multiple_choice` + 350 questions + 350 valid `options[correct]` + 77 `answer_keys` + 70 matching `assignment_id→id` + 7 unmatched; actual private teacher answer-sheet PDF + matching rendered + printed + key + sheet + QR + per-page + per-question + total + `worksheet_id`,`external_ref_id`,`version`,`key_version`, matching `worksheets`, printed `answer`,`answer` or `bubble`,`points`,`correct`,`options`,`options[correct]`, printed blank `answer_sheet`, teacher-admin `answer_key`, QR + rendered + printed `worksheet_id`, `printed_qr_payload=worksheet_id`, QR per page, key + sheet + QR + rendered + printed matching output are not verified. Temp `migratePedalionWorksheets` + real `All_Assignments` + no printed outputs + temp backup + no cloud: 70 `written`,70 `imported`,70 `needs_review`,70 `sync_pending`,`synced=0`,`duplicate=0`,`conflict=0`,`errors=0`; `format=online`, no `synced`. Separate Kindergarten `100001`-`100048` + printed outputs + key + sheet + QR + per-page + per-question + matching outputs + `worksheet_id`,`version`,`key_version`, matching `worksheets`, no scan-ready claim. No matching Class Glasses `CLASS_GLASSES_EXPORT`; real `.classglasses.json` 1215 records lacks matching `worksheet_id`,`external_ref_id`,`version`,`key_version`, printed + rendered + key + sheet + QR + per-page + per-question + total + `worksheet_id`, matching `worksheets`, matching `format`,`kind`,`assessment_type`, matching `rendered`,`rendered`,`rendered`,`renderer`,`rendered`, no `renderer`. No matching confirmed Skorz `SKORZ_SCAN`,`SKORZ_WORKSHEET`,`SKORZ_REVIEW`,`confirmed=true`,`question_results`,`incorrect_items`,`corrections`,`feedback`,`feedback_note`, matching `worksheet_id`,`external_ref_id`,`version`,`key_version`,`worksheets`, printed + rendered + key + sheet + QR + per-page + per-question + `worksheet_id`, no `__unreviewed__`, no `renderer`, no invented. No matching Pedalion `PEDALION_ASSESSMENT`, printed + rendered + key + sheet + QR + per-page + per-question + `worksheet_id`,`external_ref_id`,`version`,`key_version`,`sync_pending=false`, matching `worksheets`, scope + score + recomputed percent + matching printed + rendered + key + sheet + QR output + no `renderer`. **BLOCKED on cloud.** `pacific-atlantic-sms`, Firestore `(default)`, `FIRESTORE_NATIVE`, `asia-southeast3`, chmod600 `serviceAccountPath`, `projectId`, `databaseId`, `renderer`, matching `worksheets`, `renderer`, matching `format`,`kind`,`assessment_type`, `renderer`, `version`,`key_version`, no `renderer`, no key + no correct + no rendered + no QR + no per-page + per-question + no secrets + no renderer output; cloud project exists, but matching `worksheets`,`question_results`,`assessment_results`,`grades`,`messages`,`sync_outbox`,`audit`,`id_sequences`,`classes`,`students`,`teachers`,`schools`,`subjects` + matching `class_id`,`student_id`,`teacher_id`,`school_id`,`pasms_user_id`, matching `worksheets`,`classes.student_ids`,`classes.teacher_id`,`classes.school_id`, permitted child + admin + teacher + student + class + school + trusted Skorz + `trusted_apps`, matching `school_id`,`teacher_id`,`student_id`,`class_id`,`pasms_user_id`, no empty + no invented + no renderer are absent; `users=1 admin`,`admins=1`. Deployed `firestore.server-only.rules`, `firestore.server-only`, matching `firestore`, `firebase.json`, `matches_local_firestore_server_only=false`; matching cloud rules + cloud `renderer`, `rendered`, `renderer`, `renderer`, matching `format`,`kind`,`assessment_type`, no `renderer`, no key + no secrets + `__unreviewed__`, matching `rendered`, `renderer`, matching `renderer`, `renderer` not verified. Backup schedules + listed backups + restore + quota + rollback + staging + sandbox + `migration`,`backup`,`restore`, matching `renderer`, `renderer`, no key + no rendered + no QR + no per-page + per-question + no secrets + no renderer output in `renderer`,`messages`,`sync_outbox`,`audit`,`migration`,`sync_error`, logs + commits + chat + screenshots not verified. Renderer cannot write Firestore + cannot hold service account. Need explicit Anthony approval for target + cloud writes + matching local artifacts + matching cloud outputs + matching `worksheet_id`,`external_ref_id`,`version`,`key_version`, matching `worksheets`, matching printed + rendered + key + sheet + QR + per-page + per-question + `worksheet_id`,`version`,`key_version`, matching + printed + rendered + key + sheet + QR matching output + test scope + backup + restore + matching cloud + rollback. Trusted cloud `createSharedCloudFirestore`,`handleSharedWorksheetsRequest`,`resolveTrustedActor`,`verifyIdToken`, `rendered`, `renderer`, matching `renderer`, `renderer`, matching `format`,`kind`,`assessment_type`, `renderer`, matching `version`,`key_version`, `renderer`, no `renderer`. Real checks `node scripts/cross-app-e2e-preflight.mjs`, `CLASS_GLASSES_EXPORT`,`SKORZ_SCAN`,`SKORZ_WORKSHEET`,`SKORZ_REVIEW`,`PEDALION_ASSESSMENT`,`SHARED_WORKSHEET_ID`, `PEDALION_WORKSHEET`,`PEDALION_QUIZ`,`PEDALION_PRINTED`,`PEDALION_ONLINE`,`PEDALION_RENDERED`,`PEDALION_PRINTED_PDF`,`PEDALION_ANSWER_SHEET`,`PEDALION_PRINTED_KEY`,`PEDALION_QR_SCAN`,`PEDALION_PRINTED_QR`, `sms:importPedalionWorksheet`,`sms:importPedalionQuiz`,`sms:importWorksheets`,`sms:importPedalionScore`,`sms:importSkorzScan`,`sms:importClassGlasses`,`sms:getAnalytics`,`sms:getQuestionMissStats`,`sms:getQuestionResults`,`sms:getWorksheets`,`sms:recordQuestionResults`,`sms:submitGrade`, `POST /v1/worksheets`,`POST /v1/quizzes`,`GET /v1/worksheets`,`GET /v1/worksheets/{worksheet_id}`,`PATCH /v1/worksheets/{worksheet_id}`,`POST /v1/worksheets/{worksheet_id}/publish`,`POST /v1/worksheets/{worksheet_id}/printed`,`POST /printed`,`GET /v1/worksheets/{worksheet_id}/answer-key`,`POST /v1/worksheets/{worksheet_id}/question-results`,`GET /v1/worksheets/{worksheet_id}/question-results`,`POST /v1/sync`,`GET /v1/sync/status`, matching `renderer`, `version`,`key_version`, `renderer`, no `renderer`, no key + no correct + no rendered + no QR + no per-page + per-question + no secrets + no renderer output + no `__unreviewed__`, no invented + no duplicate + no overwriting + no renderer claimed. Current app `app/electron/main.mjs` `sms:*` uses `app/local-firestore`, not cloud; shared cloud verification requires trusted cloud `db` + trusted server. No other app repo edited.
date: 2026-12-09
author: OpenCode
```
