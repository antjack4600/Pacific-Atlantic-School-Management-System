# PASMS Analytics Phase A1 Design

**Status:** Approved by Anthony 2026-12-07. **Scope:** PASMS-native Analytics A1; no other app changes.

## Intent
Make PASMS Analytics match Class Glasses reference dashboard + metrics, then expose richer stats PASMS can prove from real enrolled school/student data. Same metric definitions + visuals. **No fake analytics.** PASMS no enrolled schools + no registered students → empty state `No school/students enrolled yet. Analytics will appear when student data is available.`

## Current PASMS mapping
- classes `class_id,name,subject_id,teacher_id,grade_level,student_ids`, `school_id` optional on class? PASMS class schema doesn't list school_id but additive data may include it; use teacher/student school inference.
- students `student_id,name,grade_level`, `school_id` optional; classes reconstruct `class_id`, but **do not add `class_id` to persisted grades**.
- grades `student_id,teacher_id?,subject_id?,score_percent,letter,passed,level,term?,graded_at,graded_by`; score percentage only; `gradeFromPercent`.
- attendance `student_id,class_id,status,teacher_id,recorded_by,taken_at`; `present/absent/tardy/leave`.
- teachers `teacher_id,name,school_id?`; organizations `school_id,name`.
- subjects `subject_id,name`.
- No `assessmentName`, `pointsScored`, `pointsPossible`, per-question results in PASMS grades; helper can read equivalent analytics input but not claim PASMS stores it.

## Class Glasses parity
Port `calcPercent`, `recordPercent`, `studentAverage`, `studentTermSummary`, `classAverage`, `classAssessmentAverage`, `rankStudent`, `comparisonByAssessment`, `classDistribution`, `LANGS not relevant`. Render `student-hero`, `hero-pills`, `cards`, `chart-card`, `side-rail`, `RankGrid`, `assessment-list`, `Overview`, `Final Grade` only where supported. Class Glasses `Grade4` renamed School; `Grade4Average`→`schoolAverage`; `Grade4Rank`→`schoolRank`. **Assessment drill-down only when `assessment_name` + class/student + classmate score rows exist; otherwise `assessmentBreakdown` uses `subject_id`.** Terms shown from real data; **Final Grade Term1+Term2; Term3 excluded until started**. No fabricated `pointsScored/pointsPossible`.

## Extra PASMS stats
`scoreSummary` mean/median/min/max/range/Q1/Q3/IQR/population-standard-deviation/pass-rate; letter A/B/C/F + Pass/Fail; per-student, per-class, per-subject, per-teacher, per-grade-level, per-school; term + per-class + per-student + school + class progression; attendance present/absent/tardy/leave + rate + rates + per-class + per-student + per-teacher + per-school + recent/frequent non-present; at-risk support flags based only on observed data (`lowScore`, `declining`, `attendance`, `missingWork`, `noData` labels, not judgments); staffing; cohort + filters.

## Filters + scoping
`teacher_id`, `student_id`, `subject_id`, `term`, `school_id`, `class_id`, `class_ids`; infer class membership + school. `school_id` checks school id on student/teacher/class/organization + teacher school, not `teacher_id`. `class_ids` checks reconstructed student class membership. `student_id` checks `student_id`. `subject_id` checks `subject_id`. `term` checks `term`. `gradeFilters` + `attendanceFilters`. `renderer` sends `class_ids`. Filters no secrets.

## Accessibility + privacy + security
Semantic tables/captions/headings, keyboard + focus, contrast + forced colors + reduced motion, `aria-live`, no inline styles (PASMS CSP), escape renderer content. Server-side `analytics.read`, scope from verified caller in production; currently local single operator + renderer `role` preview not real auth. Rank views expose no names; selected-student views only already-appropriate PASMS data. No secrets. No payment. No external remote content. No new dependencies. No real cross-app sync yet. No change to grade schema or grading authority.

## Phased handoff
A1 PASMS native; A2 Class Glasses `pointsScored/pointsPossible/assessmentName/term/summary`; A3 Skorz `source_app="skorz"`, per-question + assignment + score + points + scan id + incorrect + feedback; A4 Pedalion `source_app="pedalion"`, shared `worksheet_id`, `assessment_name`, `points_scored`, `points_possible`, `percent`, `subject`, `term`, `student_id`, `school_id`, `external_ref_id`, `sync_pending`; shared `pasms_user_id`. Leave `PASMS-HANDOFF` + `PEDALION-ATTENTION`.
