# School Management System — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Phase-1 core of the School Management System — a web-based management system for one school covering roster, attendance, and the American-scale grading system, with teacher/staff/student/parent portals and a spreadsheet-compatible gradebook export.

**Architecture:** Phased greenfield on the proven stack already in this repo — Firebase Auth + Firestore + Storage (client SDK, following existing Pedalion patterns), vanilla-JS frontend, Node ESM backend/tests via `node --test`. Phase 1 = web core only; mobile (Capacitor), desktop (Electron), AI photo/video grading, Pedalion integration, finance and teacher-comms arrive in later phases.

**Tech Stack:** Firebase Auth + Firestore + Storage (client + admin); vanilla JS frontend (`website-*.js` pattern); Node ESM (`"type": "module"`) tests via `node --test`; Capacitor for Android later.

**Spec:** `docs/superpowers/specs/2026-11-28-school-management-system-design.md`

## Global Constraints

- American grading authority: fail <70; C = 70–79; B = 80–89; A = 90–100. Single authority; no grade path bypasses it.
- Gradebook must be spreadsheet-compatible (Excel / Google Sheets / LibreOffice): XLSX + CSV export.
- Phase 1 core only: roster, attendance, grading, portals. No AI grading, no Pedalion integration, no full finance in this plan.
- No pilot/sample: build the full Phase-1 core for the school.

## Review Focus

1. Raw % computation + final aggregation — design left open; owning task must pin computation and aggregation.
2. Spreadsheet gradebook row granularity + cell contents — design left open; owning task must pin.
3. Letter boundary/rounding — bands at whole numbers (fail <70; C 70–79; B 80–89; A 90–100); decide rounding behavior at 1 decimal.
4. Portal visibility / auth scoping (staff, teacher, student, parent).
5. Phase-1 scope discipline — no pilot/sample; full core.

---

## Tasks

### Task 1: American grading authority + grade aggregation + tests

**Files:**
- Create: `sms/grading.mjs`
- Test: `tests/sms-grading.test.mjs`

**Interfaces:**
- Consumes: none (pure functions).
- Produces: `gradeFromPercent(percent) -> { letter, passed, level }`, `aggregatePercent(scores: number[]) -> number`.

- [ ] **Step 1: Write the failing test** (`tests/sms-grading.test.mjs`)

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeFromPercent, aggregatePercent } from '../sms/grading.mjs';

test('fail below 70', () => {
  const g = gradeFromPercent(69);
  assert.equal(g.passed, false);
  assert.equal(g.letter, 'F');
});
test('C band 70-79', () => {
  assert.equal(gradeFromPercent(70).letter, 'C');
  assert.equal(gradeFromPercent(79).letter, 'C');
  assert.equal(gradeFromPercent(70).passed, true);
});
test('B band 80-89', () => {
  assert.equal(gradeFromPercent(80).letter, 'B');
  assert.equal(gradeFromPercent(89).letter, 'B');
});
test('A band 90-100', () => {
  assert.equal(gradeFromPercent(90).letter, 'A');
  assert.equal(gradeFromPercent(100).letter, 'A');
});
test('aggregate averages scores', () => {
  assert.equal(aggregatePercent([70, 80, 90]), 80);
  assert.equal(aggregatePercent([70, 71]), 70.5);
});
```

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test tests/sms-grading.test.mjs`
Expected: FAIL (module missing).

- [ ] **Step 3: Implement `sms/grading.mjs`**
One line: pure functions, rounding to 1 decimal for aggregation, bands [70,80,90) fail/<70, C [70,79], B [80,89], A [90,100].

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test tests/sms-grading.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

### Task 2: Firestore data layer + security rules for SMS (roster/attendance/grades)

**Files:**
- Create: `sms/sms-firestore.rules` (or extend existing rules), `sms/sms-types.mjs` (data shapes).
- Test: `tests/sms-data.test.mjs` (schema-level).

**Interfaces:**
- Consumes: Task 1 (grade letters).
- Produces: Firestore collections: `users` (role), `students`, `teachers`, `classes`, `subjects`, `attendance`, `grades`.

- [ ] Write failing tests → run → implement → run → commit.

### Task 3: Teacher/staff grade entry → gradebook persistence

**Files:** Create: `sms/sms-store.mjs` (Firestore writes), `sms/sms-api.mjs` (callable functions), `website-sms-*.js` (UI hooks).

**Interfaces:** Consumes: Tasks 1–2. Produces: `submitGrade(...)`, `getGrades(...)`.

- [ ] TDD cycle → commit.

### Task 4: Student/parent/teacher portal views (web)

**Files:** Create: `sms/portal-*.js` (views); Modify: existing site shell as needed.

**Interfaces:** Consumes: Tasks 2–3.

- [ ] TDD cycle → commit.

### Task 5: Spreadsheet export (XLSX/CSV) of gradebook → Excel/Google Sheets/LibreOffice compatible.

**Files:** Create: `sms/sms-export.mjs`.

**Interfaces:** Consumes: Task 1/3. Produces: `exportGradebookXlsx()`, `exportGradebookCsv()`.

- [ ] TDD cycle → commit.

### Task 6: Full test suite + local serve + browser exercise (Anti-Error Rule)

**Files:** Test: extend `tests/`.

**Interfaces:** Consumes: Tasks 1–5.

- [ ] Run full `npm test` → green.
- [ ] Serve locally + browser exercise of changed flows → clean console.
- [ ] Commit.

---

## Handoff

Plan complete and saved to `docs/superpowers/plans/2026-11-28-school-management-system.md`. Per the user's directive to begin building now and not stop until finished, execution proceeds with the subagent-driven workflow on this plan.
