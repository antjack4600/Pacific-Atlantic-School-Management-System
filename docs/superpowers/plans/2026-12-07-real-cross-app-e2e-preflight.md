# Real Cross-App E2E Preflight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Native approved. Steps checkbox.

**Goal:** Add reusable no-secret preflight for actual Class Glasses + confirmed Skorz + linked Pedalion cross-app E2E readiness.

**Architecture:** `scripts/cross-app-e2e-preflight.mjs`; pure `preflightCrossAppE2E` + CLI; Node `fs/promises`; only reads user-specified no-secret artifacts; no output content. **Spec:** `docs/superpowers/specs/2026-12-07-real-cross-app-e2e-preflight-design.md`.

**Tech Stack:** Node ESM, `node:test`, existing `docs/cross-app-e2e.md`, `tests/cross-app-e2e.test.mjs`, PASMS `registerAnalyticsIntegrations`.

## Global Constraints
- PASMS only. No secrets read/printed. No sample-as-real. No invented artifacts. `BLOCKED` when absent. `READY_FOR_REAL_E2E` not `PASS`. No actual E2E claim. No screenshot claim. No payment. No other apps. No pushed. No merge. No grading change. No `class_id`. `gradeFromPercent`. no `__unreviewed__`. confirmed teacher. no overwrite/duplicate checks delegated to PASMS; preflight checks no secrets + shared ids + presence + shape.
- `CHANGE-NOTE`, `PASMS-HANDOFF`, `PEDALION-ATTENTION`, `Skorz`, `Pedalion`, `Class Glasses`, `PASMS`.
- no inline styles irrelevant.

## Review Focus
1. No env + no artifacts → `BLOCKED`, names only, no thrown secret content.
2. Required artifacts exist but required fields missing → `BLOCKED`, exact missing field names.
3. Shared `worksheet_id` mismatch across Class Glasses / Skorz / Pedalion / `SHARED_WORKSHEET_ID` → `BLOCKED`.
4. Skorz `__unreviewed__`, `confirmed!==true`, no `question_results`, no `answer_key`, no `points_possible` etc. → `BLOCKED`.
5. Secret-like keys/values in artifacts → `BLOCKED` + key paths only; no print value.

## Tasks
### Task 1: Preflight module + tests
**Files:** create `scripts/cross-app-e2e-preflight.mjs`, `tests/cross-app-e2e-preflight.test.mjs`; modify `docs/cross-app-e2e.md`.
**Interfaces:** `preflightCrossAppE2E(env?: NodeJS.ProcessEnv): Promise<PreflightResult>`; `PreflightResult { ok,status,missing,checks,shared_worksheet_id? }`; CLI `node scripts/cross-app-e2e-preflight.mjs`.
- [x] test no env `BLOCKED` no throw + no secrets
- [x] test missing field names
- [x] test shared `worksheet_id` mismatch
- [x] test `__unreviewed__`, `confirmed`, `answer_key`, per-question, Pedalion `external_ref_id`, Class Glasses points + ids
- [x] test secret-like keys `password`, `secret`, `token`, `api_key`, `credential`, `service_account`, `private_key`
- [x] test ready synthetic preflight `READY_FOR_REAL_E2E`, explicitly not real E2E
- [x] implement minimal no output content + no network + no writes
- [x] run test + full + build + smoke + `git diff --check` + `git add -A` + commit

### Task 2: Run if real artifacts supplied
Requires actual artifacts. Run preflight. If `READY_FOR_REAL_E2E`, call **real `sms:importClassGlasses` + `sms:importSkorzScan` + `sms:importPedalionScore` + `sms:getAnalytics`** with `SHARED_WORKSHEET_ID`, matching ids, no secrets; verify gradebook + per-question + feedback + no duplicate + shared `worksheet_id`, re-run duplicates. **No actual artifacts currently; no claim.**
