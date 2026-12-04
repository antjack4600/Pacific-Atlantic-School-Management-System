# Student Performance Analytics Design (SMS)

> **Date:** 2026-12-04
> **Status:** Approved in conversation (2026-12-04) — approach approved; plan next.

## Intent

Give SMS users data-analytics capability over school data: how a student performs against their class/cohort, how cohorts compare, attendance and staffing stats — scoped by role.

## Goals / Non-goals / Anti-goals

- Goals: student-vs-class/cohort average; cross-class (subject+grade) comparisons; prior-year same-class comparison; cross-school cohort comparisons (school A vs B, same graduating cohort/subject/term); attendance averages; student/teacher counts and ratios; privacy-preserving rank display (percentile, no names).
- Non-goals (v1): gender/age cohort breakdowns (Phase-1 student docs lack these fields); schedule model on teacher dashboard (separate feature); real cross-institutional ("nationwide/global") data (v1 = schools in the database); new data collection.
- Anti-goals: client-side authority for analytics; publishing names for comparisons; assigning numeric identifiers to students for rank purposes.

## Constraints

- Hard lines in force: no secrets; no payment/tax/disbursement; no client-auth elevation; no real-auth claim; no full double-entry GL; no GAAP/legal claims; single American grading authority (`sms/grading.mjs`); round2; no negative except credit/refund; additive; no-overwrite; closed-period no silent edit; audit append-only.
- Architecture pattern: pure module + server IPC + renderer tab (decided, approved).
- Teacher scoping: server-side via teacher identity (`teacherUidMatches` semantics); parent: student's enrolled classes; student: self only; admin: all.

## Approaches considered

- **A (chosen): pure module `app/analytics.mjs` + new `sms:getAnalytics` IPC behind `can()` + new Analytics tab.** Consistent with finance/payroll/staff-attendance patterns; keeps scoping server-side.
- **B: client-side compute over `sms:snapshot` data.** Rejected — breaks server-side scoping/privacy (teacher/parent/student views).
- **C: extend `app/finance.mjs` aging helpers.** Rejected — wrong domain.

## Decisions (v1 interface sketch)

- `app/analytics.mjs` pure functions (names/signatures to be implemented per plan Task 2):
  - cohort average for (subject, term, cohort of classes),
  - student percentile/rank within cohort (0–100; no names),
  - attendance aggregates per class/student,
  - staffing ratio stats.
- IPC: `sms:getAnalytics` with args {actor context derived server-side, scope filters} behind `can(ACTOR, 'analytics.read')`-style gate (to be named in plan; reusing existing grade.read finance-style actions where possible).
- Renderer: new "Analytics" tab.

## Out of scope / deferred

- Gender/age fields; schedule; real auth; cross-institutional data; export formats beyond existing CSV/XLSX patterns.
