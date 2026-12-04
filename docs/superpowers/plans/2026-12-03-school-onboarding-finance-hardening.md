# School Onboarding + Finance Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement approved safe subset: school staff/teacher onboarding + data integrity + **Approach A** finance hardening, no payment/tax/disbursement/secrets/legal claims.

**Honest limits:** **approach A** (not full double-entry); **no payment processing; no tax; no disbursement/bank transfer; no legal payroll; no GAAP/legal claim; `disbursement=not_processed`; `tax_withholding=not_calculated`; `payment` ≠ payment processing**; **no real-auth claim** (Electron `local-admin`; server-side `can`, no client-claimed role; trusted Firebase separate, not wired; no SSO/MFA); **no full GL**; **not GAAP**; `school_id` optional slug `''` safe default no cross-school leak; **`staff_attendance`**; **reconciliation** not forced to zero, unmatched reported, no double counting; **no secrets**.

**Architecture:** Pure modules in `app/`, additive schema, `LocalFirestore`, Electron IPC, vanilla renderer, `node --test`; reuse `app/finance.mjs`, `app/payroll.mjs`, `app/data-import.mjs`, `sms/sms-store.mjs`; no new dependencies; no full double-entry yet.

**Tech Stack:** Node.js ESM, Electron, ExcelJS, `node:test`; existing local JSON `LocalFirestore`; optional trusted Firebase separate.

**Spec:** `docs/superpowers/specs/2026-12-03-school-onboarding-finance-hardening-design.md`

## Global Constraints

- Project `Pacific Atlantic School Management System`; **not** connected to Pedalion; no “Pedalion” requirement.
- **No secrets**; no payment keys; no service-account printing; no `.env` in repo.
- **No payment processing / disbursement / bank transfer**; `disbursement=not_processed`.
- **No tax calculation**; `tax_withholding=not_calculated`; no legal/GAAP claim.
- **No real-auth claim**; Electron currently `local-admin`; trusted Firebase not wired into app; **role checked server-side in app layer**, not client. **`sms:getPortal` hardened `can`** (authz server-side; client `role`/`uid` not trusted; read-only view). Trusted server-only collections `/finance`,`/payroll`,`/staff_attendance`,`/audit`,`/organizations` + `/grades` in `firestore.server-only.rules`; `app/firebase-trusted.mjs` scaffold not wired; no Firebase deploy; no emulator-verified claim.
- **No `class_id` grade shape**; single American grading authority `sms/grading.mjs`; don’t alter grading.
- Flat scalar **CSV/XLSX**; no nested cells; round money 2; no negative except `credit`/`refund`.
- **Additive schema**; don’t break existing records; **no `git checkout`/reset/overwrite**; repo has **uncommitted user changes**; read before edit.
- TDD RED→GREEN; `node --test tests/*.test.mjs`; no false “done”; no pixel claims.
- No new paid service; no new dependency; no Firebase deploy; no push unless asked.

## Review Focus

1. **Partial import** on invalid row → no partial write; backup restores. 
2. **Duplicate `teacher_id`/`uid`/`student_id`** → rejected; no silent merge; no duplicate `uid`. 
3. **Referential integrity** `class.teacher_id`→`teacher`, `roster`→`student`, `finance.party_id`→`student/staff`, `linked_attendance_id`→`staff_attendance`. 
4. **`teacher_id` vs `uid`**: `teacher_id` (school id) != `uid` (auth id); `uid!==teacher_id` allowed; no mismatch rejection; no duplicate `uid`; trusted grading `classes.teacher_id` matches server `uid` or teacher `uid` mapping; no trusting client role. 
5. **`school_id`** missing → safe default; no cross-school leak. 
6. **Finance negative/NaN/Infinity/rounding** → rejected; `credit/refund` explicit; round2. 
7. **Period + audit** missing → `period=''`, `created_by='local-admin'`, `audit_id` generated; closed period no silent edit. 
8. **Reconciliation** not forced to zero; unmatched reported; no double counting. 
9. **No payment** record `payment` ≠ processing; no disbursement/tax. 
10. **No secrets** in CSV/XLSX/notes; unknown fields rejected. 

---

### Task 1: Staff/teacher onboarding schema + role server

**Files:** Create `app/onboarding.mjs`, `app/roles.mjs`; Modify `sms/sms-types.mjs`, `app/electron/main.mjs`; Test `tests/onboarding.test.mjs`, `tests/roles.test.mjs`.

**Interfaces:**
- `validateStaff(input) -> {ok, value, errors}`; `slugId`; `normalizeStaff`. 
- `can(actor, action, resource) -> boolean`; default deny; roles `admin/teacher/student/parent`. 
- `sms:createTeacher` returns `{teacher_id,name,subject_id,school_id?,uid?,email?,role,status,...}`; `sms:createStaff` optional; `sms:createSchool`. 
- `actor` always server-side; **never** client `role`. 

- [ ] **Step 1: Write failing tests** `validateStaff rejects missing name`, `teacher_id slug`, `uid!==teacher_id allowed`, `no mismatch rejection`, `role invalid rejected`, `no secrets`, `can default deny`, `teacher cannot admin`, `parent cannot finance`, `unknown role denied`.
- [ ] **Step 2: Run `node --test tests/onboarding.test.mjs tests/roles.test.mjs` → FAIL.**
- [ ] **Step 3: Implement minimal `validateStaff`, `can`, optional `sms:createTeacher` fields, `sms:createSchool`.**
- [ ] **Step 4: Run tests → PASS.**
- [ ] **Step 5: Commit `feat: staff onboarding schema + server-side role checks`.**

### Task 2: Safe staff CSV/XLSX import + dry-run + backup + atomic import

**Files:** Modify `app/data-import.mjs`, `app/local-firestore.mjs`, `app/electron/main.mjs`, `app/electron/renderer.*`; Test `tests/onboarding-import.test.mjs`, `tests/local-firestore.test.mjs`.

**Interfaces:**
- `IMPORT_TYPES` += `staff`,`teachers`,`organizations`,`finance`,`payroll`,`staff_attendance`,`messages`; keep existing. 
- `importRows(type,rows,opts)` returns `{type,total,imported,valid,errors}`. 
- `importSpreadsheetAtomic(type,fileName,buf,{db,backup,dryRun,mode}) -> {dryRun,valid,errors,backupPath?,written}`. 
- `dryRun=true` writes nothing. `mode='reject-on-error'` default; `mode='partial'` only explicit. 
- Backup before write; no partial; no secrets. 
- `LocalFirestore.snapshot()`, `restore(snapshot)`, `transaction(fn)`. 

- [ ] **Step 1: Write failing tests** one bad row → no writes; duplicate id → no writes; dry-run no writes; backup created; no partial; unknown `teacher_id` ref → error; no secrets; CSV+XLSX staff template; `Points Scored/Given` unaffected.
- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement `importSpreadsheetAtomic` + `LocalFirestore.transaction` + `sms:importSpreadsheet` dry-run + backup + no overwrite.**
- [ ] **Step 4: Run → PASS.**
- [ ] **Step 5: Commit `feat: atomic dry-run staff import + backup`.**

### Task 3: Approach A finance schema + pure balances + aging + period + audit

**Files:** Modify `app/finance.mjs`; Create `app/chart-of-accounts.mjs`, `app/finance-aging.mjs`, `app/finance-period.mjs`, `app/finance-audit.mjs`; Test `tests/messaging-finance.test.mjs`, `tests/finance-extended.test.mjs`.

**Interfaces:**
- `createFinanceRecord` keeps existing; adds optional `school_id,party_type,party_id,invoice_id,vendor_id,staff_id,period,source,created_by,audit_id,account_tag,currency,linked_attendance_id,disbursement,tax_withholding`. 
- `FINANCE_TYPES=['charge','payment','credit','refund']`; explicit; no negative. 
- `ACCOUNT_TAGS` include `cash,bank,accounts_receivable,accounts_payable,tuition_revenue,fees_revenue,expense_salary,expense_supplies,expense_books,expense_facilities,deferred_revenue,restricted_fund,unrestricted_fund`. 
- `studentBalance`,`totals` keep; add `aging`, `byPeriod`, `byAccountTag`. 
- `createFinanceAudit`; `assertPeriodOpen`. 

- [ ] **Step 1: Write failing tests** `round2`, `NaN rejected`, `negative rejected`, `credit/refund`, `account_tag`, `aging buckets`, `period closed rejected`, `audit fields`, `no payment processing flag`.
- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement additive fields + pure funcs.**
- [ ] **Step 4: Run → PASS.**
- [ ] **Step 5: Commit `feat: approach A finance schema + aging + period + audit`.**

### Task 4: Expense/vendor + payroll-from-attendance + no payment

**Files:** Modify `app/payroll.mjs`, `app/finance.mjs`, `app/electron/main.mjs`; Create `app/staff-attendance.mjs`; Test `tests/payroll.test.mjs`, `tests/staff-attendance.test.mjs`.

**Interfaces:**
- `createStaffAttendance`; `checkIn`,`checkOut`; `hoursWorked`; `staffHours`. 
- `calculatePay` keeps existing; add optional `attendance[]`,`school_id`,`period_start`,`period_end`,`approval_status`,`created_by`,`linked_attendance_ids`; hours from attendance when provided; **no disbursement/tax**. 
- `createExpense`; `createVendor`; no payment processing. 
- `sms:staffCheckIn`,`sms:staffCheckOut`,`sms:getStaffAttendance`; `sms:calculatePay` uses `staff_attendance`. 

- [ ] **Step 1: Write failing tests** check-in/out; hours; overtime; `linked_attendance_ids`; no payment; `disbursement=not_processed`; `tax_withholding=not_calculated`; no self approval.
- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run → PASS.**
- [ ] **Step 5: Commit `feat: expense/vendor + staff attendance payroll + no payment`.**

### Task 5: Reconciliation view + CSV/XLSX + server-only finance

**Files:** Create `app/finance-reconciliation.mjs`, `app/finance-export.mjs`; Modify `app/electron/main.mjs`, `app/electron/preload.cjs`, `app/electron/renderer.*`, `app/firebase-trusted.mjs`, `firestore.server-only.rules`, `firestore.rules`; Test `tests/finance-reconciliation.test.mjs`, `tests/firebase-trusted.test.mjs`, `tests/finance-export.test.mjs`.

**Interfaces:**
- `reconcile({account,opening,closing,sourceLines,ledgerLines,period_start,period_end}) -> {matched,unmatched,reconciling,balanced}`; no forced zero. 
- `financeToCsv`, `financeToXlsx`; flat scalar. 
- `sms:getFinance`,`sms:createFinance`,`sms:exportData`,`sms:importSpreadsheet`; `sms:getReconciliation`. 
- Trusted: `/finance`,`/payroll`,`/staff_attendance`,`/audit`,`/organizations` server-only; verified actor; `can`. 
- `firestore.server-only.rules` keep `/grades`; add finance/payroll. 

- [ ] **Step 1: Write failing tests** reconciliation no double count; unmatched; no tax; CSV/XLSX; role denied; `/finance` server-only; no payment.
- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run → PASS.**
- [ ] **Step 5: Commit `feat: reconciliation + CSV/XLSX + server-only finance`.**

### Task 6: Renderer finance tab + onboarding UX + verification

**Files:** Modify `app/electron/renderer.html`, `app/electron/renderer.js`, `app/electron/style.css`, `app/electron/preload.cjs`; Test `tests/renderer-smoke.test.mjs`.

**Interfaces:** Finance tab shows totals/balance/aging/period/audit/reconciliation/CSV/XLSX/payroll/expense/vendor/no-payment; staff onboarding template/dry-run/backup; accessible; no secrets. 

- [ ] **Step 1: Write failing smoke test** finance fields; no payment; staff template; no secrets; role. 
- [ ] **Step 2: Run → FAIL.**
- [ ] **Step 3: Implement minimal UI.**
- [ ] **Step 4: Run `node --test tests/*.test.mjs` → PASS.**
- [ ] **Step 5: Run `npm run dist` + `SMOKE=1 npx electron . --no-sandbox` → verify.**
- [ ] **Step 6: Commit `feat: finance tab + onboarding UX`.**

### Task 7: Honest limits + docs + cleanup

**Files:** Modify `README.md`, `SESSION_CONTEXT.md`, `docs/superpowers/plans/2026-12-03-school-onboarding-finance-hardening.md`; no secrets. 

**Honest limits documented (all three docs):** approach A; no payment/tax/disbursement; no real auth; no full GL; `school_id`; `staff_attendance`; reconciliation; not GAAP; `sms:*` finance + onboarding; `sms:getPortal` hardened `can`; trusted `/finance`,`/payroll`,`/staff_attendance`,`/audit`,`/organizations` server-only; `firestore.server-only.rules`; `scrubFinance`; staff template/dry-run/backup; no secrets; no `class_id`; single grading authority `sms/grading.mjs`; additive; no checkout/reset/overwrite; existing uncommitted changes preserved; no Firebase deploy; no push; no new dep. **Not in this plan (separate later): full double-entry GL, real auth/SSO/MFA, multi-tenant sync, tax, legal payroll, payment processing, disbursement, GAAP.** **TDD no doc-only requirement** for this docs task (no new tests; same verification runs; code tasks remain TDD RED→GREEN).

- [x] **Step 1:** Update docs: approach A; no payment/tax/disbursement; no real auth; no full GL; `school_id`; `staff_attendance`; reconciliation; not GAAP; `sms:*` finance/onboarding; `sms:getPortal` hardened `can`; trusted `/finance`,`/payroll`,`/staff_attendance`,`/audit`,`/organizations`; `firestore.server-only.rules`; `scrubFinance`; staff template/dry-run/backup. 
- [x] **Step 2:** `node --test tests/*.test.mjs` (`npm test`). 
- [x] **Step 3:** `npm run dist` + smoke `SMOKE=1 npx electron . --no-sandbox`. 
- [x] **Step 4:** `git status` no secrets (no `.env`, no service-account/payment keys, no private material; no `git checkout`/reset/overwrite; no push). 
- [x] **Step 5:** Commit `docs: honest onboarding/finance limits`. 

---

## Self-review

- Spec coverage: **A1 + A2 + approach A** + no-payment + no-tax + no-disbursement + no-secrets + no-real-auth + **no full GL** + **not GAAP** + TDD + **trusted** + **`sms:*` finance + onboarding** + **`sms:getPortal` hardened `can`** + server-only `/finance`,`/payroll`,`/staff_attendance`,`/audit`,`/organizations` (`firestore.server-only.rules`) + CSV/XLSX + **`scrubFinance`** + audit + **reconciliation** + payroll + **`staff_attendance`** + **`school_id`** + **staff template/dry-run/backup** + `scrubFinance` no secrets. 
- Honest limits: `disbursement=not_processed`; `tax_withholding=not_calculated`; `payment` ≠ payment processing; no legal/GAAP claim; no real-auth claim (`local-admin`; server-side `can`; no client role; trusted Firebase not wired); no full double-entry. 
- Gaps explicitly **not in this plan**: full double-entry GL, real auth/SSO/MFA, multi-tenant sync, tax, legal payroll, payment processing, disbursement, GAAP. **Separate later plans.** 
- No new dep; no Firebase deploy; no push; no `git checkout`/reset/overwrite; existing uncommitted changes noted; no overwrite; no secrets. TDD RED→GREEN; `node --test`; no false done. **TDD no doc-only requirement** for Task 7. 

## Execution handoff

Plan complete. **Please review.** User already approved suggestions + “all now”, but **not hard-line violations**. 

Choose execution approach: **Subagent-driven** (recommended) or **Native**. 
