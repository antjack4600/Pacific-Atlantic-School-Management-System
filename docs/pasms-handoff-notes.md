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
