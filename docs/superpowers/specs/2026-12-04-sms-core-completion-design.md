# SMS Core Completion Design (Pacific Atlantic SMS) — finishing phase

> **Date:** 2026-12-04
> **Status:** Draft → awaiting owner approval (hard gate before any build)

## Intent

Close the remaining gaps in the Pacific Atlantic School Management System core so it is **complete and sellable**, before any external integration work (Skorz / Pedalion) is revisited.

## What remains (from honest limits, all open at `a28ec2f`)

1. **Parent linked-child enforcement** on tuition payment recording (`sms:recordTuitionPayment`) — flagged in final re-review as NOT yet enforced. Parent may only record a tuition payment for the child linked to them.
2. **Trusted backend wiring into live data flows** — trusted scaffold exists (`app/firebase-trusted.mjs`, verified actor, server-only rules) but is not wired into the Electron app data flows; not emulator-verified.
3. **Full taste gate / visual QA** — process item (taste-skill GATE, pixel review).
4. **Native iOS / Android runtime verification** — mobile packaging done, runtime not verified; iOS not built.
5. **Legal / compliance review** — not done.
6. **No "all issues solved" claim cleanup** — docs honesty pass.

## Goals / Non-goals / Anti-goals

- **Goals:** close #1 with TDD; keep hard lines intact; get the core to a genuinely sellable state.
- **Non-goals (this phase):** trusted-backend wiring (#2), taste gate (#3), native builds (#4), legal (#5) — separate effort items.
- **Anti-goals:** no payment processing / no tax / no disbursement / no real-auth-claims beyond verified token / no GAAP / no legal-finance claims.

## Constraints (hard lines, in force)

- Server-side `can`; no client-claimed role; no client `ledgerLines`; no client-auth elevation.
- `disbursement=not_processed`; `tax_withholding=not_calculated`; no payment processing; no bank transfer; no tax calc.
- No-overwrite create; closed-period no silent edit; append-only audit; referential integrity (`teacher_id`, `student_id`, parent↔child) live; safe IDs; no secrets; local-first.

## Approaches considered — parent linked-child enforcement

- **A (chosen):** enforce at finance-record creation via optional `parent_id` + actor-aware check. Tuition payments created with a `parent_id` must have that parent linked to the record's `student_id` (parent.child === student). Trusted path: if actor role is `parent`, the student must be their linked child; if `admin`, allowed.
- **B:** handler-only lookup of parent by `student_id`; no `parent_id` field added. Rejected as primary — A keeps linkage explicit and reuses referential-integrity checks.

## Decisions

- A is chosen (explicit `parent_id` + linkage validation; admin allowed through).

## Out of scope for this design

- Trusted Firebase wiring into live data flows.
- Taste gate, native builds, legal review.

## Build plan (next tasks, post-approval)

- Task 1: failing tests for parent↔linked-child tuition enforcement.
- Task 2: implement enforcement (pure helper + trusted/local handler wiring).
- Task 3: verify (suite, dist, smoke), docs honest-limits update, commit.

## Approval

Awaiting owner approval of this design before any build.
