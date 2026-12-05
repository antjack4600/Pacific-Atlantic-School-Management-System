# Student Performance Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a role-scoped school data-analytics capability to the Pacific Atlantic SMS — cohort averages, cross-cohort/prior-year/cross-school comparisons, privacy-preserving ranks, attendance and staffing stats — via pure module + server IPC + renderer tab.

**Architecture:** Pure functions in `app/analytics.mjs` compute aggregates over grade/attendance/teacher/student collections; a new server IPC action (`sms:getAnalytics`) behind the existing server-side `can()` gate and teacher/parent/student/admin scoping seams; the renderer gets a new "Analytics" tab. Approach approved in the design (`docs/superpowers/specs/2026-12-04-student-performance-analytics-design.md`); pure-module + IPC + tab chosen over client-side compute.

**Tech Stack:** Node ESM app modules + `node:test`/`node:assert` (pure module tests), Electron `ipcMain` handlers + preload bridge, vanilla JS renderer (`app/electron/renderer.{html,js,css}`), LocalFirestore-compatible db. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-04-student-performance-analytics-design.md`

## Global Constraints

- Hard lines in force (from project decisions): no secrets; no payment processing/tax/disbursement; `disbursement=not_processed`; `tax_withholding=not_calculated`; no real-auth/SSO/MFA/full-GL/GAAP/legal claims; no client-auth elevation (server-built `ACTOR`, `can()` default-deny); no client `ledgerLines`; single American grading authority in `sms/grading.mjs`; round2; no negative amounts except explicit credit/refund; additive; no-overwrite create semantics; closed period no silent edit; append-only audit.
- Local-first; no new deps; spreadsheet-compatible export patterns preserved; no real payment anywhere.

## Review Focus

Five input classes/failure modes the plan must cover tests for:
1. Cross-school scoping/aggregation (org vs teacher vs student views over multiple schools in DB).
2. Teacher identity ruling (`teacher_id` school id vs `uid` auth id; `teacherUidMatches`).
3. Privacy-preserving rank display (percentile without names; student sees own rank only).
4. Prior-year cohort comparison semantics (same class/subject/term across years).
5. Attendance status semantics (present/absent/tardy/leave; averages) and staffing ratios.

---

## Task 1: Analytics pure-module test fixtures and failing tests

**Files:**
- Create: `tests/analytics.test.mjs`
- Create: `app/analytics.mjs` (stub — functions not yet implemented; tests must fail)

**Interfaces:**
- Consumes: grade/attendance/teacher/student-shaped records (plain objects, as produced by existing validators).
- Produces (names/signatures the implementation must provide — pinned here so Task 2 implements exactly these):
  - `cohortAverage(grades, { subject_id, term, class_ids }) -> number | null`
  - `studentPercentile(grades, { student_id, subject_id, term, class_ids }) -> number` (0–100; cohort-only, no names)
  - `attendanceAggregate(attendance, { class_id }) -> { present, absent, tardy, leave, rate }`
  - `staffingRatio(students, teachers, { school_id }) -> number`

- [ ] **Step 1: Write the failing tests**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cohortAverage, studentPercentile, attendanceAggregate, staffingRatio } from '../app/analytics.mjs';

test('cohortAverage averages scores across a cohort of classes', () => { ... });
test('studentPercentile returns 0-100 within cohort without names', () => { ... });
test('attendanceAggregate computes status counts + rate', () => { ... });
test('staffingRatio computes student/teacher ratio for a school', () => { ... });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/analytics.test.mjs`
Expected: FAIL (module/functions not implemented).

- [ ] **Step 3: Commit**

---

### Task 2: Implement `app/analytics.mjs` pure functions

**Files:**
- Create: `app/analytics.mjs`
- Test: `tests/analytics.test.mjs`

**Interfaces:**
- Consumes: grade/attendance/teacher/student records (plain objects).
- Produces: the four pinned functions above + any private helpers (e.g., cohort grouping).

- [ ] **Step 1: Write the failing test** (from Task 1, already failing).

- [ ] **Step 2: Run test to verify it fails** (RED).

- [ ] **Step 3: Implement `app/analytics.mjs` with the pinned signatures.**

One line on approach: group grades by (subject, term, class) from `class_ids` cohort, average `score_percent`; percentile via rank ordering among cohort members (no names); attendance aggregate counts statuses + rate = present/(present+absent+tardy+leave)? (decide; pin in test); staffing ratio = students/teachers for school.

- [ ] **Step 4: Run test to verify it passes** (GREEN).

- [ ] **Step 5: Commit** — `feat: analytics pure module cohort/rank/attendance/staffing functions`.

---

### Task 3: Server IPC `sms:getAnalytics` + preload + `can()` gate

---

### Task 4: Renderer Analytics tab

**Files:**
- Modify: `app/electron/renderer.html` (add tab + panels)
- Modify: `app/electron/renderer.js` (fetch via `window.sms.getAnalytics`, render)
- Modify: `app/electron/renderer.js` / style as needed (keep vanilla; escapeHtml)

**Interfaces:**
- Consumes: `sms:getAnalytics` via preload; pure module results.
- Produces: Analytics tab UI (student vs cohort avg, comparisons, attendance stats, staffing stats, rank display).

- [ ] **Step 1: Add tab markup + render function.**
- [ ] **Step 2: Wire refresh + tab click.**
- [ ] **Step 3: Run suite incl. renderer-smoke** → PASS.
- [ ] **Step 4: Commit** — `feat: analytics tab in renderer`.

---

### Task 5: Final verification, docs touch, close-out commit

**Files:**
- Test: full `npm test`
- Build: `npm run dist`; `SMOKE=1 npx electron . --no-sandbox`

- [ ] **Step 1: Run full suite** → PASS.
- [ ] **Step 2: `npm run dist` + smoke** → SMOKE_RENDERED, no SMOKE_ERROR.
- [ ] **Step 3: Docs update** (README/SESSION_CONTEXT analytics note — keep honest: v1 scope).
- [ ] **Step 4: Commit** — `feat: school data analytics end-to-end (module + IPC + tab + verify)`.

---

## Self-Review

1. **Spec coverage:** intent/goals/decisions covered by Tasks 1–5; non-goals (gender/age, schedule, real auth, cross-institutional) intentionally deferred — noted.
2. **Step scan:** steps are single actions with checkable results; bodies avoided except where needed (implementation detail lines kept minimal).
3. **Type consistency:** interfaces pinned in Task 1/2 must be reused in Task 3/4 — flagged for executor.
4. **Review Focus:** cross-school scoping, teacher uid mapping, privacy rank, prior-year semantics, attendance semantics — each gets a test in Tasks 1–2/3.
5. **Proportion:** plan length vs work — acceptable (4 code tasks + final gate).

## Execution Handoff

**Plan complete and saved to `docs/superpowers/plans/2026-12-04-student-performance-analytics.md`. Please review the plan. Which execution approach would you prefer?**

- **Subagent-driven** — fresh subagent per task + fresh reviewer per task + whole-branch review at end.
- **Native** — I implement every task myself in this session, then one fresh reviewer on the most capable model checks the whole branch; cheapest/fasted; no independent review until the end.

**For this plan I recommend Subagent-driven, because the tasks have clear interfaces between them (pure module → IPC → renderer) and a shipped mistake in analytics scoping would be a security-relevant regression.

Does the plan capture what you want, and which approach should we use?
