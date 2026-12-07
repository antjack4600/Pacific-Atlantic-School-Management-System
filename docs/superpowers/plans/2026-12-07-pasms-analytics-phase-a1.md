# PASMS Analytics Phase A1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax. User explicitly approved Native + all recommendations; no further check-ins.

**Goal:** Match Class Glasses analytics visuals + metrics on PASMS-native real data; add richer PASMS stats; render clear empty/no-data states.

**Architecture:** Pure `app/analytics.mjs` metric helpers; `sms:getAnalytics` reads existing `organizations/classes/students/teachers/grades/attendance`, correctly scopes data, returns rendered-ready analytics; vanilla renderer `renderAnalytics` draws Class Glasses-style cards, rank grids, term chart, breakdowns; native rendered output uses existing PASMS CSP + theme vars. No new dependency.

**Tech Stack:** Electron 45, vanilla HTML/CSS/JS, Node `node:test`, existing PASMS `gradeFromPercent`, existing local Firestore. No Recharts in PASMS; native rendered bars/CSS match layout + metric parity.

**Spec:** `docs/superpowers/specs/2026-12-07-pasms-analytics-phase-a1-design.md`

## Global Constraints
- PASMS only; no Class Glasses/Pedalion/Skorz/Pedalion-Edtech repo changes.
- Real data only; no fake/sample analytics; empty state exactly `No school/students enrolled yet. Analytics will appear when student data is available.` when no schools + no students.
- No secrets; no payment; no other products.
- Single grading authority `sms/grading.mjs` `gradeFromPercent`; score percent rounded 1dp before PASMS banding; `F <70; C 70–79; B 80–89; A 90–100`; derived letter/passed/level re-derived; no caller-supplied derived fields trusted.
- No persisted grade `class_id`; `score_percent`; no per-question claims; Term 3 excluded from Class Glasses Final Grade until started; no Skorz/Pedalion data yet.
- Privacy `no names in rank views`; user/data content not translated; aggregate no secrets.
- Class Glasses hardcodes Grade 4 renamed PASMS **School**; Class average + School average + Class rank + School rank.
- `CHANGE-NOTE` + `PASMS-HANDOFF` + `PEDALION-ATTENTION` readable notes.

## Review Focus
1. No schools + no students → empty; no schools but students → no-analytics? Renderer shows no analytics only when both no schools + no students per handoff; separate no enrolled scope otherwise.
2. Students with no grades + classes with no students → clear no-data, not fake zeros as measured scores.
3. Rank ties + one-student cohorts + invalid scores → stable ranks, no NaN, `null`, no accidental percentile inflation.
4. Class + school filters with PASMS no `class_id` grades → class membership reconstructed from `classes.student_ids`, not grade `class_id`.
5. Multi-class/multi-subject + term + school + teacher filtering → correctly scoped grades/attendance/classes, no accidental `school_id` match against `teacher_id`.

## Files
- Modify `app/analytics.mjs` pure helpers.
- Modify `app/electron/main.mjs` `sms:getAnalytics`.
- Modify `app/electron/renderer.html` Analytics section + filters.
- Modify `app/electron/renderer.js` `refreshAnalytics`, `renderAnalytics`, submit wiring.
- Modify `app/electron/style.css` Class Glasses analytics CSS + responsive + forced colors.
- Create `docs/superpowers/specs/2026-12-07-pasms-analytics-phase-a1-design.md`.
- Create `tests/analytics-phase-a1.test.mjs`; run full `tests/*.test.mjs`, packaged `npm run dist`, `SMOKE=1`, `git diff --check`, `git add -A`, commit.

## Pure helpers
- `round2`, `validScore`, `recordPercent` returns valid `score_percent` or `percent`, or `pointsScored / pointsPossible * 100`, else `null`; does not trust derived `letter/passed/level`.
- `average`, `studentAverages`, `classAverage`, `studentTermSummary`, `classAssessmentAverage`, `comparisonByAssessment`, `classDistribution`, `rankStudent`, `calcPercent`, `scoreSummary`, `letterDistribution`, `groupBreakdown`, `attendanceBreakdown`, `termTrends`.
- `scoreSummary(values)` returns `{ count, average, median, min, max, range, q1, q3, iqr, standardDeviation, passRate }`.
- `letterDistribution(grades)` returns `{ A, B, C, F }` + `passed`, `failed`, `letterDistribution`, `passRate`.
- `groupBreakdown(grades,keyFn,...)` returns per-group `{ id,name,gradeCount,studentCount,average,median,min,max,passRate,letterDistribution }`.
- `rankStudent(records, studentId, scopeClassIds=null)` returns `{ rank,total,average }`; `null` when no student; deterministic sorting `average desc`, then id ascending; shared per-student `score_percent`, no name exposure.
- `attendanceBreakdown(attendance, class_id='')` returns `present/absent/tardy/leave`, `total`, `rate`, `nonPresent`, `tardyRate`, `absentRate`, `leaveRate`.
- `termTrends(grades, studentId, classId, schoolId...)` returns per-term `student`, `classAverage`, `schoolAverage`, `gradeCount`, `improvement`.

## IPC output `sms:getAnalytics`
- `emptyState`, `hasSchools`, `hasStudents`, `hasClasses`, `hasGrades`, `hasAttendance`, `noDataReason`
- `classes`, `classesTotal`, `students`, `studentCount`, `teacherCount`, `schoolCount`, `gradeCount`, `gradeCountTotal`, `attendanceCount`
- `cohortAverage`, `classAverage`, `schoolAverage`, `studentAverage`, `studentPercentile`, `staffingRatio`
- `classRank`, `schoolRank`, `classPeers`, `schoolPeers`, `studentRank`
- `scoreSummary`, `letterDistribution`, `passRate`, `median`, `scoreSpread`, `quartiles`
- `subjectBreakdown`, `classBreakdown`, `teacherBreakdown`, `gradeLevelBreakdown`, `schoolBreakdown`, `termTrends`, `studentProgress`, `topStudents`, `bottomStudents`
- `attendanceByClass`, `attendanceBreakdown`, `attendanceTrends`, `atRisk`, `supportFlags`
- `classGlasses`: `{ classes, students, records, summaries }` normalized compatible view; `records` internal `class_id` mapping only, **persisted grades unchanged**.
- `unsupported`: `assessmentName`, `pointsScored`, `pointsPossible`, per-question, Skorz, Pedalion, Term3, shared account, other apps, without claiming data.

## Rendering
- Filters `analyticsTeacher`, `analyticsStudent`, `analyticsSubject`, `analyticsTerm`, `analyticsSchool`, `analyticsClass`; `analyticsFilters` submit.
- `renderAnalytics(p)` `student-hero`, summary `cards`, `chart-card`, `side-rail`, `side-rank-card`, `rank-box`, `assessment-list`, `term-compare`, `subject-breakdown`, `class-breakdown`, `teacher-breakdown`, `attendance`, `risk`, `no-data`.
- Student name shown only `student-hero` for selected own/admin scoped view; rank grids use no names except own `isSel`, consistent `no names in rank views`.
- Term chart per-term `student`, `classAverage`, `schoolAverage`, higher better; subject + class + teacher + attendance tables; `role=status`, `aria-live`, `aria-pressed` if used, keyboard accessible; `forced-colors`, reduced motion.
- Class Glasses native CSS cloned + PASMS token mapping; not full Recharts pixel parity; screenshot unavailable.

## PASMS-HANDOFF
- `from_app: PASMS`; `to_app: All`; `status: in-progress`; shared dashboard on PASMS-native data; Pedalion/Skorz/Class Glasses adapters later; contracts listed.
- `PEDALION-ATTENTION`: Pedalion only if future per-assessment/worksheet output; shared `worksheet_id`, `answer_key`, `question_results`, printed IDs; `points_scored`, `points_possible`, `assessment_name`, `source_app`, `external_ref_id`; no grading bypass.
