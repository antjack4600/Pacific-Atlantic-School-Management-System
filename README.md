# Pacific Atlantic School Management System

**PASMS = Pacific Atlantic School Management System. PASMS is the focus point of the ecosystem + system of record + matching + scoring + grading authority.**

**Canonical hierarchy: PASMS → Pedalion → Skorz → Class Glasses.** PASMS then Pedalion then Skorz then Class Glasses. **Pedalion, Skorz, Class Glasses are standalone components**; every other app is a standalone component of PASMS, not a replacement. Each app can run without PASMS + local-first; when PASMS linked, shared PASMS-compatible contracts + one PASMS account + shared IDs connect matching `worksheets`, matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, `question_results`, `grades`, `messages`, matching `version`, matching `key_version`, matching `external_ref_id`, matching output + scoring. See `docs/ecosystem-hierarchy.md`.

Separate repo; no external connection without explicit permission. No secrets.

## Status

Phase-1 SMS core (seeded from build progress). **No secrets in repo.**

- `sms/grading.mjs` — single American grading authority (`gradeFromPercent`, `aggregatePercent`); fail <70; C 70–79; B 80–89; A 90–100; round to 1 decimal before band; `passed` = rounded >= 70. No grade path bypasses it.
- `sms/sms-types.mjs` — Phase-1 Firestore shapes + validators (`/users`,`/classes`,`/subjects`,`/attendance`,`/grades`; grade `letter`/`passed`/`level` re-derived; `isValidGrade`).
- `sms/sms-store.mjs` — `createGradeStore`; `submitGrade` / `getGrades`; per-class teacher scoping + roster; admin full; trusted server-auth; read re-validation. Ruled shape carries **no `class_id`**.
- `sms/sms-api.mjs` — `createSmsApi`; server-authoritative actor from `/users` (+`/parents`); `SmsError`. **Must be wrapped as a trusted callable** (verified `ctx.auth`); `/grades` writes should be server-only in production.
- `website-sms-grades.js` — client hook `window.PasmsGrades` (legacy name `PedalionSmsGrades` noted for history; do not rename public hook without a migration); **does not forward client `auth`**. <!-- PASMS-HANDOFF: Pedalion/PASMS client grade hook; IDs/fields must stay PASMS-compatible. -->
- `firestore.rules` — standalone SMS rules (separate Firebase project required; not emulator-verified here).
- `tests/` — `node --test`. Run `npm test`.


## Legal / FERPA (draft)
- See `docs/LEGAL_AND_FERPA_DISCLAIMER_DRAFT.md` (draft for owner/legal review). PASMS does not process payments/taxes/disbursement and provides no legal/compliance guarantee.
## School data analytics (2026-12-04) — cohort / rank / attendance / staffing

Approved approach (brainstorming): pure module `app/analytics.mjs` + server IPC `sms:getAnalytics` (behind `can` `analytics.read`, server-side `ACTOR`) + renderer Analytics tab.

- Pure fns: `cohortAverage`, `studentPercentile` (0–100 rank, no names), `attendanceAggregate`, `staffingRatio`.
- IPC `sms:getAnalytics` returns scoped aggregates (cohort avg, percentile, attendance by class, staffing ratio); `analytics.read` gate added.
- Renderer: Analytics tab (`sms:getAnalytics` via preload; server-computed; role-scoped teacher/student/parent/admin; no names in rank views; no payment; no tax; no real-auth claim; no secrets).
- v1 scope: comparisons across schools/years/grades within the DB; gender/age cohort breakdowns deferred (Phase-1 student docs lack those fields); schedule deferred (separate feature).
- TDD: `tests/analytics.test.mjs` (9 tests); full suite green after module + IPC + tab (`npm test` → 282/282; `npm run dist`; `SMOKE=1 npx electron . --no-sandbox` → `SMOKE_RENDERED`).

## Optional attendance: manual toggle + teacher class attendance + QR scan / self mark (2026-12-04)

Design/plan: `docs/superpowers/specs/2026-12-04-attendance-manual-qr-design.md`, `docs/superpowers/plans/2026-12-04-attendance-manual-qr.md`.

- **Staff manual toggle** (top-right of appbar; clearly labeled `Attendance`; on → green + reads `Present`, off → reads `Not present`): writes staff presence records via `staff_attendance` check-in/out (`sms:setAttendanceMode`; `can attendance.mode`; server-side `recorded_by`; source=`manual-toggle`; no payment/tax/real-auth/GAAP).
- **Teacher class attendance**: per-class check-all button rendered from roster (`#classAttendance` → `sms:takeClassAttendance`; `can attendance.takeClass`; batch-creates attendance records from roster; no silent edit; no overwrite).
- **Per-student manual mark**: existing attendance flow (`sms:createAttendance`; `can attendance.write`; statuses `present | absent | tardy | leave`).
- **Student self mark**: `sms:attendanceScan` (`can attendance.scan`) marks self present.
- **QR scan**: scan payload → `sms:attendanceScan` attendance record (status default `present`; teacher/staff scans supported); scan info → spreadsheet → existing `sms:importSpreadsheet` attendance path marks present.

Hard lines: server-side `can`; no client role; referential integrity/no-overwrite live; no secrets; no payment/tax/disbursement; no real-auth/legal/GAAP.

## Platform plan

Electron desktop app (sellable). Separate website required. quiz scores → gradebook is optional/later with permission.

## Skills used

Honestly applied: superpowers brainstorming/test-driven-development/subagent-driven-development; modern-web-guidance; webapp-testing; (+ planned web-design-guidelines/taste-skill/responsive-design/accessible-animation/security-review).

## School onboarding + finance hardening (2026-12-03 plan) — approach A, honest limits

Approved safe subset in `docs/superpowers/plans/2026-12-03-school-onboarding-finance-hardening.md` (spec `docs/superpowers/specs/2026-12-03-school-onboarding-finance-hardening-design.md`); Tasks 1–6 complete, Task 7 honest docs. **No secrets.** No new dependency; no paid service; **no Firebase deploy**; **no push** unless asked. **TDD** RED→GREEN; no false "done"; no pixel claims.

### Onboarding (staff/teacher + schools)
- **Additive schema**; nothing existing broken; no `class_id` grade shape; grading unchanged (single authority `sms/grading.mjs`).
- `app/onboarding.mjs` `validateStaff`/`normalizeStaff`/`slugId`/`createTeacher`/`createStaff`/`createSchool`; **`school_id`** optional flat-scalar slug; missing `school_id` → safe default `''`; **no cross-school leak**; `organizations` `school_id`+`name` (`sms:createSchool`→`organizations`; `sms:getOrganizations`; not `schools`).
- `teacher_id` (school/staff id) and `uid` (auth id) are distinct; `uid!==teacher_id` allowed; no `teacher_id`/`uid` mismatch rejection; no duplicate `teacher_id`/`uid`/`student_id`; no silent merge; referential integrity; trusted grading `classes.teacher_id` matches server `uid` or a teacher `uid` mapping; `app/referential-integrity.mjs` `checkReferences`; no `__proto__`; safeDocId `class.teacher_id`→teacher, roster→student, `finance.party_id`→student/staff, `linked_attendance_id`→`staff_attendance`, `linked_attendance_ids`→`staff_attendance`; unknown fields rejected; no secrets; `STAFF_STATUSES`.
- `app/roles.mjs` `can(actor, action, resource)`; **default deny**; roles `admin`/`teacher`/`student`/`parent`; **server-side role checks, never client-claimed role**; `actor` always server-built; **no real-auth claim** (Electron `local-admin`; trusted Firebase separate, not wired; no real SSO/MFA/login; no `administration` alias).
- **`sms:*` finance + onboarding IPC** (`app/electron/main.mjs`, exposed `app/electron/preload.cjs`; server-authoritative actor; `can`; safe errors; `scrubFinance`): onboarding `sms:createTeacher`, `sms:createStaff`, `sms:createSchool`, `sms:getOrganizations`, `sms:createStudent`, `sms:createClass`, `sms:createParent`, `sms:updateRoster`; finance `sms:createFinance`, `sms:getFinance`, `sms:createExpense`, `sms:getExpenses`, `sms:createVendor`, `sms:getVendors`, `sms:getReconciliation`, `sms:recordTuitionPayment`; payroll `sms:calculatePay`, `sms:getPayroll`, `sms:exportPayroll`; **staff_attendance** `sms:staffCheckIn`, `sms:staffCheckOut`, `sms:getStaffAttendance`; import/export `sms:importSpreadsheet`, `sms:exportData`, `sms:exportBackup`, `sms:exportGradebook`; `sms:getGrades`/`sms:submitGrade`; `sms:setPeriodStatus`/`sms:getPeriods`; `sms:staffTemplateXlsx`. **No client role; no payment; no tax; no disbursement.**
- **`sms:getPortal` hardened `can`**: authorization checked **server-side** (`can(ACTOR, ...)`); client `role`/`uid` is **not** an authz claim; `role` arg only selects a **read-only** portal view; data scoped server-side; no finance leak. (Previously a `local-admin`-only read; not real auth.)

### Finance — approach A (NOT full double-entry GL; NOT GAAP)
- **approach A**: keep `app/finance.mjs`; additive flat-scalar records; **not full double-entry**; **not GAAP / not legal / not tax / not a legal chart of accounts**; no legal advice.
- `FINANCE_TYPES = charge|payment|credit|refund`; explicit; **no negative amounts except explicit `credit`/`refund`**; NaN/Infinity rejected; **round2** money; no nested cells; **no secrets**; `student_id` required; `record_id`; `recorded_at`. `payment` is a ledger entry only.
- Additive optional: `school_id`, `party_type`, `party_id`, `invoice_id`, `vendor_id`, `staff_id`, `period`, `source`, `created_by`, `audit_id`, `account_tag`, `currency`, `linked_attendance_id`, `disbursement`, `tax_withholding`.
- `app/chart-of-accounts.mjs` `ACCOUNT_TAGS` (cash, bank, accounts_receivable, accounts_payable, tuition_revenue, fees_revenue, expense_salary, expense_supplies, expense_books, expense_facilities, deferred_revenue, restricted_fund, unrestricted_fund); **flat tags, not double-entry**; `byAccountTag`.
- Balances `studentBalance`, `totals`; `aging` (`app/finance-aging.mjs`, aging buckets); `app/finance-period.mjs` `period` + `PERIOD_STATUSES` + `assertPeriodOpen`/`isPeriodOpen` + `byPeriod`; `period=''` default; **closed period no silent edit**; persisted `periods` `PERIOD_STATUSES` + `loadClosedPeriods` + `assertPeriodOpen` wired `sms:createFinance`/`sms:createExpense`/`sms:recordTuitionPayment`/`sms:calculatePay`/`importSpreadsheetAtomic`/`firebase-trusted.createFinance`; `/audit` `createFinanceAudit` `appendFinanceAudit` no-overwrite; `app/finance-audit.mjs` `createFinanceAudit` (`audit_id` generated; `created_by` server-side default `local-admin`; `school_id`; action; before/after); **no secrets in audit**.
- **Reconciliation** `app/finance-reconciliation.mjs` `reconcile({account,opening,closing,sourceLines,ledgerLines,period_start,period_end})` → `{matched,unmatched,reconciling,balanced}`; **not forced to zero; unmatched reported; no double counting**; period + account scoped; **not a legal/GAAP reconciliation**; `sms:getReconciliation`.
- **CSV/XLSX flat scalar** `app/finance-export.mjs` `financeToCsv`/`financeToXlsx`; no nested cells; round2; no secret columns; **`scrubFinance`** deep-scrub drops secret-named keys (incl `authorization`, `token`, `api_key`, `secret`, `credential`, `service_account`, `cookie`, `session`, `bearer`, `password`...); **no secrets in CSV/XLSX/notes**. Gradebook XLSX+CSV `app/gradebook-export.mjs`. **No secrets exported.**
- **Parent linked-child enforcement (SMS core completion, 2026-12-05)**: trusted `createFinance` resolves actor; `parent` role may record only for their linked child via `app/parent-link.mjs` (`linkedStudentId`, `parentMayRecordFor`); parent with no linked child / non-linked child → `permission-denied: parent may record only for their linked child`; admin (incl. local `local-admin`) allowed. `sms:recordTuitionPayment` now enforces parent↔linked-child.
- **Staff CSV/XLSX onboarding**: `app/data-import.mjs` `IMPORT_TYPES += staff, teachers, organizations, finance, payroll, staff_attendance, messages`; `importSpreadsheetAtomic(type,fileName,buf,{db,backup,dryRun,mode})`; **`dryRun=true` writes nothing**; `mode='reject-on-error'` default → **no partial write**; `mode='partial'` explicit; **backup snapshot BEFORE write** (restorable); no overwrite; no silent edits; no duplicates; unknown fields rejected; no secrets; `LocalFirestore.snapshot/restore/transaction`. **Staff template** `staff-onboarding-template.csv` + `staff-onboarding-template.xlsx` (correct headers, flat scalar, no secrets sample; CSV + XLSX same headers; `sms:staffTemplateXlsx`) + **dry-run** + **backup** in renderer; `sms:importSpreadsheet`. `pay` numeric finite ≥0 round2 no-negative.
- **`staff_attendance`** `app/staff-attendance.mjs` `{attendance_id,staff_id,school_id,check_in_at,check_out_at?,role,recorded_by,source}`; `createStaffAttendance`,`checkIn`,`checkOut`; `hoursWorked`,`staffHours`; hours rounded 2; no negative hours; check_out ≥ check_in; `recorded_by` server-side; no pay change. Collection `/staff_attendance`.
- **Payroll** `app/payroll.mjs` `calculatePay` (salary/hourly; allowances/deductions; overtime; round2; no negative; gross/net); additive `attendance[]`, `school_id`, `period_start`, `period_end`, `approval_status`, `created_by`, `linked_attendance_ids`, `approved_by`; **hours from `staff_attendance` when provided; no double count**; `linked_attendance_ids` recorded; **no self-approval** (`approval_status='approved'` requires distinct `approved_by` ≠ created_by ≠ staff_id); server-side `can`. **Expense/vendor** `createExpense`,`createVendor`; no payment. Collection `/payroll`.
- **No payment processing / no tax / no disbursement**: `disbursement='not_processed'`; `tax_withholding='not_calculated'`; `payment` ≠ payment processing; **no bank transfer; no Stripe/PayPal/payment provider; no payout; no payment keys/secrets; `sms:recordTuitionPayment` records a `payment` ledger entry only**; **no tax calculation; no legal payroll; not GAAP; not full double-entry**. `sms:recordTuitionPayment` still requires `can`. 

### Server-only trusted backend + rules
- `app/firebase-trusted.mjs` trusted scaffold: **separate Firebase project**; `firebase-admin` v14; verified ID token; `resolveTrustedActor`; server-side `can`; **no client-claimed role**; service account read from a **chmod-600 path outside repo, never printed**; **no secrets**; **not wired into Electron; not emulator-verified; no Firebase deploy; no real-auth claim**. `TRUSTED_SERVER_ONLY_COLLECTIONS`. **no `class_id`.**
- `firestore.server-only.rules`: keep `/grades` server-only; **`/finance`, `/payroll`, `/staff_attendance`, `/audit`, `/organizations` server-only (`allow read, write: if false`); trusted server (Admin SDK) only; no client read/write; no client role; default deny**. Separate `firestore.rules`; separate Firebase project; **not emulator-verified here**; not a payment/tax system.

### Honest limits — explicitly NOT in this plan (separate later plans)
**no full double-entry GL**; no GAAP/legal/financial-reporting certification; **no tax**; no legal payroll; **no payment processing**; **no disbursement/bank transfer**; **no real auth/SSO/MFA**; no multi-tenant cloud sync; no secrets; no `class_id`; single grading authority unchanged. No "all issues solved" claim.

### Verification (run; no false "done"; no pixel claims; no doc-only requirement for this docs task)
1. `node --test tests/*.test.mjs` (or `npm test`) — TDD RED→GREEN; all green.
2. `npm run dist` — electron-builder package; output `release/`.
3. smoke `SMOKE=1 npx electron . --no-sandbox` — packaged/unpacked run renders; no console errors.
4. `git status` — **no secrets**, no `.env`, no service-account/payment keys, no private material; no `git checkout`/reset/overwrite; existing uncommitted changes preserved; **no push** unless asked. Commit `docs: honest onboarding/finance limits`.

## Known caveats (carried, not blocking)

- finding-3-clause-2 parked: no-roster read==write parity; read scoped-to-own + rostered/grade-present.
- Trusted Firebase callable + `/grades` server-only recommended; trusted scaffold not wired/emulator-verified; see `firestore.server-only.rules`.
- Spreadsheet XLSX+CSV export **implemented**: gradebook (`sms:exportGradebook`, `app/gradebook-export.mjs`) and finance (`app/finance-export.mjs`, `sms:exportData`); flat scalar; `scrubFinance` no secrets. (CSV/XLSX export-compatible; not a GAAP report.)
- `isValidClass` `student_ids` element validation minor.
- Client hook name `PasmsGrades` is current (legacy name `PedalionSmsGrades` kept only as history in docs; avoid breaking rename without migration).
