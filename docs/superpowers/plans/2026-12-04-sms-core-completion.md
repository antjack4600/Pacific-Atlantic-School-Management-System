# SMS Core Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce parent↔linked-child tuition payment scoping (first core-completion task) and verify the SMS core is finished.

**Architecture:** New pure module `app/parent-link.mjs` holds parent↔student linkage helpers; the trusted Firebase API (`createFinance`) applies the parent-linked-child check server-side after actor resolution.

**Tech Stack:** Node ESM pure modules + `node:test`/`node:assert`; Electron + trusted Firebase Admin scaffold; no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-04-sms-core-completion-design.md`

## Global Constraints

- Hard lines: no secrets; no payment processing/tax/disbursement; `disbursement=not_processed`; `tax_withholding=not_calculated`; no real-auth/SSO/MFA/full-GL/GAAP/legal-finance claims; server-side `can`; no client-claimed role; no client `ledgerLines`; single American grading authority; round2; no negative except credit/refund; additive; no-overwrite create; closed-period no silent edit; append-only audit; referential integrity (`teacher_id`, `student_id`, parent↔child) live; local-first; safe doc IDs; no secrets.
- No new dependencies. No client-claimed roles. Server-side `can` only.

## Review Focus

1. Parent with no linked child → must be denied (not silently allowed).
2. Parent paying for a non-linked child → must be denied (parent↔linked-child linkage).
3. Admin (incl. local `local-admin`) recording tuition payment for any student → allowed.
4. Finance still rejects `disbursement`/`tax_withholding` overrides and negative amounts (regression).
5. Closed-period / no-overwrite / append-only-audit still enforced after the new check (regression).

---

## Task 1: Failing tests for parent↔linked-child tuition enforcement

**Files:**
- Create: `tests/parent-tuition.test.mjs`
- Create: `app/parent-link.mjs` (stub — function names/signatures pinned here)

**Interfaces:**
- Consumes: parent doc shape `{ student_id, name? }` (docs keyed by uid).
- Produces: `linkedStudentId(parent) -> string`, `parentMayRecordFor(parent, student_id) -> boolean`.

- [ ] **Step 1: Write the failing tests**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkedStudentId, parentMayRecordFor } from '../app/parent-link.mjs';

test('parent linked to s1 may record tuition payment for own linked child', () => {
  assert.equal(parentMayRecordFor({ student_id: 's1', name: 'Ada' }, 's1'), true);
});

test('parent may NOT record tuition payment for a non-linked child', () => {
  assert.equal(parentMayRecordFor({ student_id: 's1', name: 'Ada' }, 's2'), false);
});

test('parent without linked child may NOT record', () => {
  assert.equal(parentMayRecordFor({ name: 'NoChild' }, 's1'), false);
});

test('no parent context (admin) may record for any student', () => {
  assert.equal(parentMayRecordFor(null, 's9'), true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/parent-tuition.test.mjs`
Expected: FAIL — module `../app/parent-link.mjs` missing.

- [ ] **Step 3: Implement `app/parent-link.mjs` minimal code to make tests pass** (implement full pinned helpers).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/parent-tuition.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/parent-tuition.test.mjs app/parent-link.mjs
git commit -m "test: failing parent linked-child tuition payment tests"
```

## Task 2: Implement parent↔linked-child enforcement

**Files:**
- Create: `app/parent-link.mjs` (full implementation)
- Modify: `app/firebase-trusted.mjs` (`createFinance` — after actor resolution + record creation, parent check)

**Interfaces:**
- Consumes: `app/parent-link.mjs` (`linkedStudentId`, `parentMayRecordFor`); trusted actor `{ uid, role }`.
- Produces: trusted `createFinance` denies parent-role tuition/payment writes for non-linked children.

- [ ] **Step 1: Implement `app/parent-link.mjs`.**

```js
export function linkedStudentId(parent) { ... }
export function parentMayRecordFor(parent, student_id) { ... }
```

- [ ] **Step 2: Wire into trusted `createFinance`** (parent check after record creation; deny with `permission-denied: parent may record only for their linked child`).

- [ ] **Step 3: Run full suite → PASS.**

- [ ] **Step 4: Commit**

```bash
git add app/parent-link.mjs app/firebase-trusted.mjs tests/parent-tuition.test.mjs
git commit -m "feat: parent linked-child tuition payment enforcement"
```

## Task 3: Final verification, docs touch, close-out commit

- [ ] **Step 1: `npm test` → PASS.**
- [ ] **Step 2: `npm run dist` + smoke `SMOKE=1 npx electron . --no-sandbox` → `SMOKE_RENDERED`, no `SMOKE_ERROR`.**
- [ ] **Step 3: Docs update** — README honest-limits (parent linked-child now enforced).
- [ ] **Step 4: Commit** — `feat: sms core completion (parent linked-child tuition enforcement + verify)`.

## Self-Review

1. Spec coverage: parent↔linked-child enforcement designed + tasks cover; remaining closing items (trusted wiring, taste gate, native, legal) explicitly out of this plan.
2. Step scan: one action per step; no TBDs.
3. Type consistency: pinned helper signatures across tasks.
4. Review Focus: write-semantics (parent deny), finance-flag regressions.
5. Proportion: plan matches design scope (enforcement task), not the whole finishing phase.

## Execution Handoff

**Plan complete and saved to `docs/superpowers/plans/2026-12-04-sms-core-completion.md`. Please review the plan. Which execution approach would you prefer?**

- **Subagent-driven / Native** — for this plan I recommend **Native**, because the tasks are tightly coupled to existing trusted-API patterns and the plan carries the design decisions; no independent subagent review is needed beyond the final full-branch pass.
- Does the plan capture what you want, and which approach should we use?
