# PASMS Analytics A2–A5 + Cross-App Adapters Completion Plan

**Approved:** complete Analytics Phase A2 and all later phases; no check-ins. **Scope:** PASMS only; other apps read/contracts only; no secrets; no payment.

**Goal:** Add verified PASMS-side Class Glasses A2 + Skorz A3 + Pedalion A4 + richer A5 analytics + integration contracts; preserve A1 + `gradeFromPercent`; don’t claim real other-app sync.

## Baseline
- A1 committed `efff0f1`; full test baseline **300/300** before this slice.
- Worktree `/tmp/opencode/pasms-logo-attendance`; no other app changes; no pushed.
- **Native** execution.

## Source contracts read
- `/home/anthony/Documents/Anthony/PASMS_Ecosystem_Handoff_ClassGlasses_Pedalion_Skorz.md`
- `/home/anthony/Documents/Anthony/The_Language_Button_and_The_Color_Button.md` (shared controls already complete, not redesign)
- Class Glasses `Dashboard.jsx`, `metrics.js`, `styles.css`, `ThemeSwatches`, `TopControls`, `theme`, `i18n`, `App`, `main`, `ClassesPage`, `StudentsPage`, `ImportWorkspace`, `roster`, `store`, `validation`, `parseStardom`
- Skorz `grading`, `assignment`, `scantron*`, `scantron-review`, `partial-credit`, `video-frame`, `export`, `txt-writer`, `xlsx-writer`, `HANDOFF`, `DESIGN`, `DESIGN_REVIEW`, package, tests, web/review; clean base `b329139`
- Pedalion `renderer`, `main`, `preload`, `style`, package, `Edtech Products` + `PedalionApp`; `assignments_complete` checked, no current 110 files verified
- PASMS `analytics`, `renderer`, `main`, `preload`, `sms-store`, `sms-types`, `grading`, `report-card`, `messaging`, `finance`, `payroll`, `onboarding`, `firebase-trusted`, `data-import`, `local-firestore`, `firestore.rules`, `README`, `HANDOFF`, `SESSION_CONTEXT`, `AGENTS`, ecosystem.

## Implementation files
- `app/analytics-extended.mjs`: A2/A3/A4/A5 pure contracts + adapters + metric helpers.
- `app/electron/analytics-integrations.mjs`: `sms:importClassGlasses`, `sms:importSkorzScan`, `sms:importPedalionScore`, `sms:getQuestionMissStats`.
- `app/electron/main.mjs` `sms:getAnalytics`: read + scope `assessment_results`, `question_results`, `worksheets`; A2–A5 outputs; `finalGrade`; `sharedIdentity`.
- `app/electron/preload.cjs`: minimal safe methods `importClassGlasses`, `importSkorzScan`, `importPedalionScore`, `getQuestionMissStats`.
- `app/electron/renderer.html/.js/.css`, `app/electron/renderer.js`: assessment + worksheet filters; `renderAssessmentBreakdown`, `renderFinalGrade`, `renderQuestionAnalytics`.
- `tests/analytics-all-phases.test.mjs`, `tests/analytics-phase-a1.test.mjs`, `tests/analytics.test.mjs`, renderer + Firebase + PASMS + Skorz-adapter tests.
- Spec `docs/superpowers/specs/2026-12-07-pasms-analytics-all-phases-design.md`.
- `AGENTS.md`, `CHANGE-NOTE`, `PASMS-HANDOFF`, `PEDALION-ATTENTION`, `Skorz` + `Pedalion` + `Class Glasses` + `PASMS` handoff notes.

## Phase checklist
### A1 retained
- Core PASMS metrics; empty-state; no fake; class/school; scope; renderer; verified 300 + runtime + packaged.

### A2 full Class Glasses per-assessment + points + final
- [x] `assessmentName`, `term`, `pointsScored`, `pointsPossible`, `percent`, `score_percent`, `recordPercent`, `calcPercent`
- [x] `classAssessmentAverage`, `comparisonByAssessment`, `classDistribution`, `rankStudent`, `studentAverage`, `classAverage`, `schoolAverage`, `studentTermSummary`
- [x] per-assessment list + drilldown; classmates; student; class; school; rank; difference; score distribution; term
- [x] class + school + scope + filters + renderer + CSS; independently hand-checked fixtures
- [x] Final Grade `term1`, `term2`, `overallContributionT12`, `finalRows`, grade + contribution only if real; `overallContributionT12`; **Term 3 excluded**; no fabricated weights; no PASMS accumulative conflation
- [x] no `class_id` persisted grade; `class_id` only to find class + analytics reconstruction; no caller derived `letter/passed/level`; `gradeFromPercent`
- [x] no Class Glasses hardcoded Grade4/sample; PASMS school/grade naming

### A3 Skorz grading scan + per-question + feedback
- [x] `createSkorzScanAdapter` from printed scan + stored key contract; `source_app="skorz"`
- [x] shared `worksheet_id`, `printed_id`, `scanned_at`, `external_ref_id`, `pasms_user_id`, `student_id`, `school_id`, `class_id`, `teacher_id`, `subject`, `term`, `assignment_name`, `points_scored`, `points_possible`, `score`, `percent`, `score_percent`
- [x] `score` + `points_possible` / `pointsScored` / `pointsPossible` adapter aliases; score percent derived; no second grading authority; PASMS re-derives letter/passed/level
- [x] per-question `question_results`; `worksheet_id`, `question_id`, `correct`, `points_awarded`, `points_possible`, `response`, `subject_id`, `term`, `graded_by`, `graded_at`, `class_id`, `teacher_id`, `source_app`, `external_ref_id`
- [x] `questionMissStats(question_results,{worksheet_id})` `{question_id,missed_count,total_count,miss_rate}`; distinct `student_id`; `correct===false`; per-question + per-worksheet
- [x] `createWorksheet` registry `worksheet_id`, source, grade, subject, topic, question_ids, questions, answer_key, points_per_question, total_points, created_at, created_by; no secrets
- [x] scan review contract `__unreviewed__` blocks confirm; `confirmed` mandatory; no auto-confirm; `incorrect_items[]`, `feedback_note`, corrections; `feedback_note`; no invented answer keys
- [x] grade + per-question + student-visible message outputs; `messageDraft`; subject `Assignment feedback: <assignment_name>`; score summary; incorrect; corrections; feedback; teacher/scan reference; `source_app="skorz"`
- [x] `sms:importSkorzScan` `store.submitGrade`; `sms:submitGrade` equivalent; no `letter/passed/level` caller; no overwrite; `external_ref_id`; pending `sync_pending`; no silent drop; no `class_id` persisted grade
- [x] `grade` + per-question + message `createIfAbsent`; duplicate check; note **not claiming full atomicity across grade + per-question + message** unless tests verify rollback
- [x] `renderQuestionAnalytics`; filters `worksheet_id`, `assessment_name`, etc.
- [x] no modifications Skorz; printed worksheet creation remains Skorz/Pedalion separate

### A4 Pedalion quiz/test + shared worksheet + shared account
- [x] `createPedalionScoreAdapter` `source_app="pedalion"`
- [x] `pasms_user_id`, `student_id`, `school_id`, `teacher_id`, `class_id`, `assessment_name`, `assessmentName`, `assignment_name`, `assessment_type`, `subject`, `subject_id`, `term`, `worksheet_id`, `printed_id`
- [x] `points_scored`, `points_possible`, `pointsScored`, `pointsPossible`, `percent`, `score_percent`; score percent derived; `gradeFromPercent`; no caller derived
- [x] `date_taken`, `scanned_at`, `external_ref_id`, `id`, `record_id`; no duplicate `external_ref_id`; no overwrite
- [x] no PASMS student `sync_pending`; `pendingRecorded`; no invented grade; no linked `student_id` local pending; no linked class `sync_pending`
- [x] `sms:importPedalionScore`; find `class_id` from `classes.student_ids`; `store.submitGrade`; assessment result
- [x] `normalizeSharedIdentity`; `PASMS account across apps`; `role`, email/username; apps standalone + PASMS-linked; **not claiming real auth implemented**
- [x] no Pedalion repo modified; no payment; no secrets; no Pedalion grade authority
- [x] no actual current Pedalion `assignments_complete` 110 data verified; test fixtures independently constructed; no fake real analytics

### A5 richer + cross-app analytics
- [x] per-student; per-class; per-teacher; per-subject; per-term; per-school; per-grade-level; per-worksheet; per-question; per-source; per-assessment
- [x] average; median; min; max; range; Q1; Q3; IQR; SD; pass; fail; letter; score trend; student progress; improvement; `termTrends`
- [x] attendance present/absent/tardy/leave + rate + per-class + per-student + per-teacher + per-school + correlation `attendanceAchievement`
- [x] `atRisk`, `supportFlags`, `riskFlags`, `declining`, `low-score`, `attendance`, `no-grades`; observed only
- [x] `staffingRatio`, `classes`, `students`, `teachers`, `schools`, `gradeCount`, `attendanceCount` `attendanceByClass`
- [x] completion + `sync_pending` + `source_app` + `external_ref_id` + printed IDs + `worksheetAnalytics`
- [x] accuracy; `missed_count`; `total_count`; `miss_rate`; worst; correct; incorrect; `questionMissStats`
- [x] source app breakdown `pasms`, `class-glasses`, `skorz`, `pedalion`
- [x] shared `worksheet_id`, `pasms_user_id`, `student_id`, `school_id`, `teacher_id`, `subject`, `term`, `class_id`
- [x] PASMS `messages`, `finance`, `payroll`, `attendance`, `grades`, `report-card`, `subjects`, `onboarding`, `roster`, `classes` remain unchanged; no new payment
- [x] PASMS empty state + no fake + no sample + no invented `pointsScored/pointsPossible`, no invented `assessmentName`, no invented `worksheet_id`, no invented `answer_key`, no invented final contributions, no Term3
- [x] no other app phases; shared app-level i18n completion not claimed; merge/push not performed

## Verification contract
- `node --check app/electron/renderer.js app/electron/main.mjs app/analytics.mjs app/analytics-extended.mjs app/electron/analytics-integrations.mjs`
- `node --test tests/*.test.mjs`
- `npm run dist`
- packaged `SMOKE=1`
- renderer synthetic checks only, explicitly not real external app data; **actual Class Glasses / Skorz / Pedalion end-to-end not claimed**
- `git diff --check`; `git add -A`; commit; clean; `CHANGE-NOTE`.
