# Manual + QR-Scan Attendance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add optional attendance-taking to the Pacific Atlantic SMS — staff manual toggle (clock-in style) that writes records, teacher class attendance (check-all + per-student), student self-attendance, and QR-scan-based attendance marking, with spreadsheet integration via the existing import path.

**Architecture:** Pure helpers in a new `app/attendance-writes.mjs` (scan → attendance mapping, roster batch records) + new server IPC actions (`sms:attendanceScan`, `sms:takeClassAttendance`, staff toggle via staff-attendance check-in/out) behind server-side `can()` + preload + renderer UI (toggle, class button, student self, scan). Spread via existing `sms:importSpreadsheet` (attendance type) for scan → spreadsheet → import marking.

**Tech Stack:** Node ESM app modules + `node:test`/`node:assert`; Electron IPC + preload + vanilla-JS renderer; LocalFirestore-compatible db; no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-04-attendance-manual-qr-design.md`

## Global Constraints

- Hard lines: no secrets; no payment/tax/disbursement; `disbursement=not_processed`; `tax_withholding=not_calculated`; no real-auth/SSO/MFA/full-GL/GAAP/legal claims; server-side `can`; no client role; no client `ledgerLines`; single American grading authority; round2; no negative except credit/refund; additive; no-overwrite create semantics; closed period no silent edit; append-only audit; referential integrity (`teacher_id` must exist; no `unassigned`) live.

## Review Focus

1. Toggle write semantics (on → green/"Present" + writes check-in; off → "Not present" + writes check-out).
2. Check-all ("Students are present") vs per-student modify consistency.
3. QR payload → attendance mapping (any badge/student-id/name) + referential safety.
4. Staff scan (teacher/staff) path.
5. No regression in existing attendance/staff/payroll/finance suites.

---

## Task 1: Failing tests for attendance write helpers

**Files:**
- Create: `tests/attendance-writes.test.mjs`
- Create: `app/attendance-writes.mjs` (stub)

**Interfaces:**
- Consumes: scan payload / class doc shapes.
- Produces: `attendanceFromScan(...)`, `rosterAttendance(...)` (names/signatures pinned here).

- [ ] **Step 1: Write the failing tests**
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement `app/attendance-writes.mjs` minimal code to make tests pass** (implement full pinned helpers)
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit** — `test: failing attendance write helper tests`

### Task 2: Implement attendance write helpers

- [ ] **Step 1: Write the failing test** (from Task 1)
- [ ] **Step 2: Run → FAIL**
- [ ] **Step 3: Implement `app/attendance-writes.mjs` with pinned signatures**
- [ ] **Step 4: Run → PASS**
- [ ] **Step 5: Commit** — `feat: attendance write helpers (scan mapping, roster batch)`

### Task 3: Server IPC + can gate + preload for attendance writes

- **Files:** Modify `app/electron/main.mjs`, `app/electron/preload.cjs`, `app/roles.mjs`
- **Interfaces:** consumes `app/attendance-writes.mjs`; produces `sms:attendanceScan`, `sms:takeClassAttendance`, staff toggle write paths.
- [ ] Step 1: Implement IPC handlers + can gates + preload
- [ ] Step 2: Run full suite → PASS
- [ ] Step 3: Commit — `feat: attendance scan/takeClass/toggle IPC + can gates + preload`

### Task 4: Renderer — attendance toggle, class attendance, self, scan

- **Files:** Modify `app/electron/renderer.html`, `app/electron/renderer.js`
- **Interfaces:** consumes `sms:*` via preload; produces UI: Attendance toggle (top-right, staff; on→green/"Present" writes; off→"Not present"), class attendance button (check-all + per-student), student self-attendance button, scan entry.
- [ ] Step 1: Add toggle + class button + self + scan UI
- [ ] Step 2: Wire refresh/tab
- [ ] Step 3: Run suite + smoke → PASS
- [ ] Step 4: Commit — `feat: attendance manual toggle/class/self/scan UI`

### Task 5: Final verification, docs touch, close-out commit

- [ ] Step 1: `npm test` → PASS (expect ~282 + new)
- [ ] Step 2: `npm run dist` + smoke → `SMOKE_RENDERED`, no `SMOKE_ERROR`
- [ ] Step 3: Docs update (README attendance section, honest limits)
- [ ] Step 4: Commit — `feat: attendance manual + QR scan end-to-end (writes + UI + verify)`

## Self-Review

1. Spec coverage: toggle write / check-all / per-student / QR scan / staff scan — each gets tasks/tests.
2. Step scan: one action per step; no TBDs.
3. Type consistency: pinned signatures across tasks.
4. Review Focus: write-semantics, check-all consistency, QR match, staff scan, regressions.
5. Proportion: plan vs design — fine.

## Execution Handoff

**Plan complete and saved to `docs/superpowers/plans/2026-12-04-attendance-manual-qr.md`. Please review the plan. Which execution approach would you prefer?**

- Subagent-driven / Native — I executed natively for the analytics plan when you said "execute the plan until you are complete"; same here unless you say otherwise.
