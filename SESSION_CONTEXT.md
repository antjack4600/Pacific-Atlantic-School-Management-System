# Pacific Atlantic School Management System — SESSION CONTEXT (2026-11-29)

Durable checkpoint. Chat isn't durable; this + claude-mem + git are. **Includes all chat info relevant to building this project.**

## Identity & separation (explicit user corrections — honor)
- App name: **Pacific Atlantic School Management System**. 
- **PASMS is the focus point of the ecosystem** + **system of record** + **matching** + **scoring** + **grading authority**. Canonical hierarchy **PASMS → Pedalion → Skorz → Class Glasses**.
- **Pedalion, Skorz, Class Glasses, PASMS are standalone apps**; Pedalion + Skorz + ClassGlasses are standalone components; each can run without PASMS; linked operation uses shared contracts + shared IDs + one PASMS account.
- **No external connection without explicit permission.** No other-project changes. No cloud + matching + invented + secrets + scan-ready + Final claims unless verified.
- **Separate project + separate website + separate repo**; other repo source is not inside PASMS.
- User does NOT want inspection-only; **the Electron app IS the project** (PASMS component, sellable).
- User is providing a logo; **do not invent** — user logo used.

## Platform & app
- **Electron** (v45.5.0 installed; electron-builder) — **chosen because long-term goal is to SELL**. (Not my earlier no-Electron suggestion.) 
- **Sellable**; license **`UNLICENSED`** currently + no LICENSE file; user owns app + own product; **not legal advice; check deps + bundled content + third-party/book licenses before selling**. 
- **Separate website** in `website/`. 
- **Clickable on Desktop**: `Pacific Atlantic School Management System.desktop`. 

## On-disk project (separate git repo)
`/home/anthony/Desktop/Pacific Atlantic School Management System/`
- **GitHub:** `https://github.com/antjack4600/Pacific-Atlantic-School-Management-System` (**private**, main; `gh` antjack4600; **no secrets**; nothing pushed to ). (User also has a pending "save to github" for other projects; NOT pushed elsewhere.) 
- `app/electron/` main.mjs + preload.cjs + renderer.html + renderer.js + style.css; `app/local-firestore.mjs`; `assets/logo.svg` (+`icon.png`); `website/`; `sms/`; `tests/`; `firestore.rules`; `docs/`.
- Earlier my SMS Phase-1 also exists in repo `/home/anthony/Desktop/Edtech Products/sms/`; **untouched; not connected**; copied clean here.

## Core product (from my design + this chat)
- School management: roster/students, teachers, classes, **attendance** (present/absent/tardy/leave), academic scores + grading, **gradebook**, parent/student/teacher portals (Phase 1 web-first), parent communication + teacher↔teacher + finance (later phases), ****. 
- **American grading authority** `sms/grading.mjs` `gradeFromPercent` + `aggregatePercent`: **fail <70; C 70–79; B 80–89; A 90–100; round to 1dp before band; passed=rounded≥70; letter=level; F failing band; 0–100 finite; no path bypasses; denormalized re-checked.** 
- **Phase-1 Firestore shapes + rules** (`sms/sms-types.mjs`, `firestore.rules`, separate Firebase project needed; NOT emulator-verified): top-level `/users`(role admin/teacher/student/parent), `/classes`(class_id,name,subject_id,teacher_id,grade_level?,room?,student_ids?; teacher_id; roster; **no pilot/sample; full core**; admin full; per-class teacher scoping; array-present-strict roster; no-roster Phase-1 gap), `/subjects`, `/attendance`, `/grades`. 
- **Ruled grade shape; NO `class_id`:** `{student_id, teacher_id?, subject_id?, score_percent, letter, passed, level, term?, graded_by, graded_at}`; denormalized via `gradeFromPercent`; `isValidGrade`. 
- **`submitGrade`/`getGrades`** `sms/sms-store.mjs` + `sms/sms-api.mjs` + `website-sms-grades.js`; **caller letter/passed/level ignored; can't claim other teacher; per-class + roster; admin; role-scoped reads; newest-first; `isValidGrade` read re-validation; `SmsError`.** 
- **`window.sms`** Electron IPC (snapshot/createClass/createStudent/createTeacher/updateRoster/submitGrade/getGrades); **local-first** `LocalFirestore` JSON; **no client auth forwarded**. 

## My Electron app — what's built + state
- name/productName Pacific Atlantic SMS; `desktopName`; appId `com.pacificatlantic.sms`. 
- **Security:** contextIsolation ON, nodeIntegration OFF, **sandbox**, webSecurity, CSP `default-src 'self'; connect-src 'none'; object-src 'none'`, no remote content, `will-navigate` block, `setWindowOpenHandler` deny, permission requests denied, **no secrets**, preload minimal contextBridge, safe errors, main validates inputs, ****. 
- **UX/attractive (applied):** `web-design-guidelines` WCAG2.2 AA; semantic HTML, skip-link, `aria-current`, `aria-live`, `role`, visible `:focus-visible`, labels, `aria-hidden`, alt, caption; contrast; keyboard; reduced-motion; `prefers-contrast`; dark mode; responsive; touch ≥44px; consistent tokens; **logo brand navy #102D55/#071C3B + gold #C9A227 + blue**; hover micro-animations; no slop. (`modern-web-guidance` consulted; no template copying.) 
- **Packaged:** `electron-builder` → `release/...AppImage` + `release/linux-unpacked/...` binary; **AppImage needs FUSE (`libfuse2`)**; I verified **`linux-unpacked` binary runs** (SMOKE). 
- **Separate website** `website/index.html`. 
- **TDD:** `node --test` **79/79** + my SMS backend tests; **RED→GREEN**; real verified checks; no false claims. (my model can't view images; verified via DOM + no console errors + tests, not pixels.) 

## Skills
- Used this session: **superpowers brainstorming, test-driven-development, subagent-driven-development, modern-web-guidance, webapp-testing, web-design-guidlines/web-design-guidelines, taste-skill**. 
- **All installed skills available** (`skill`, bare ids); nothing hidden; /SEAblings-specific + many others. **No `electron` skill** (not in list). User granted **permission to install anything incl GitHub skills**. 
- (`sms` skill = SMS/MMS/WhatsApp marketing, NOT school management.) 

## Textbook knowledge (read notes first; don't re-read Done/Skimmed unless asked)
- `~/.config/opencode/BOOK_NOTES_CODING_BOOKS.md` + project copy synced; `~/Desktop/Coding and Math Books/` reference; applied architecture/quality/security/design notes. 
- **Science today:** Physics1 + Chemistry1 done; Biology1 OCR pending. (Optional for SMS content.) 
- **Licenses noted:** CK-12 CC-NC-SA, FHSST GFDL, Wikibooks... don't ship textbook text in sellable product without checking. 

## Reference school-management repos (inspected; separate; not cloned into project; )
`docs/reference-sms-repos.md`. Cloned to `/tmp/opencode/refs/`. **TareqMonwer/Django-School-Management**, **4jean/lav_sms (MIT + SECURITY.md; 7 roles; marksheet; configurable grades; exam PIN; Mark/Exam/ExamRecord; practical+theory+total; fees; library; semesters; subject CSV; PDF; noticeboard; 2026 LAVSMS scale 70/60/50/45/40/F NOT adopted)**, **JusticeEli/SchoolManagement (Kotlin+Firebase Auth+Firestore+Storage+ML+Hilt; teachers/parents/students/classes/subjects/results; marks; attendance; parents; chat/video; `StudentsMarks`; no license noted)**. **Not connecting ** 
- Reference grading patterns noted but NOT adopting other scales. 

## School onboarding + finance hardening (2026-12-03 plan; approach A) — honest limits
- **Plan/spec:** `docs/superpowers/plans/2026-12-03-school-onboarding-finance-hardening.md`; `docs/superpowers/specs/2026-12-03-school-onboarding-finance-hardening-design.md`. Tasks 1–6 complete; Task 7 honest docs. **No secrets.** No new dependency; no paid service; **no Firebase deploy**; **no push** unless asked. TDD; no false "done".
- **approach A** finance; additive; NOT full double-entry GL; **not GAAP**; **no payment processing; no tax; no disbursement/bank transfer**; `disbursement='not_processed'`; `tax_withholding='not_calculated'`; no legal payroll; no legal/GAAP claim; `payment` ledger ≠ payment processing; `sms:recordTuitionPayment` records only. No real-auth claim; server-side `can`; no client-claimed role.
- **Onboarding:** `app/onboarding.mjs` `validateStaff`/`normalizeStaff`/`slugId`/`createTeacher`/`createStaff`/`createSchool`; **`school_id`** optional slug, `''` safe default, no cross-school leak; `teacher_id`↔optional `uid`; no `teacher_id`/`uid` mismatch rejection; `teacher_id`!=`uid`; no duplicate `uid`; `uid!==teacher_id` allowed; trusted grading `classes.teacher_id` match server `uid` or teacher `uid` mapping; duplicate `teacher_id`/`uid`/`student_id` rejected; referential integrity; unknown fields rejected; no secrets; `organizations` (`sms:createSchool`→`organizations`; `sms:getOrganizations`; not `schools`). `app/roles.mjs` `can` default-deny; `ROLES=admin/teacher/student/parent`; Electron `local-admin`; **not SSO/MFA**.
- **`sms:*` finance + onboarding** (`app/electron/main.mjs` + `app/electron/preload.cjs`; server actor; `can`; `scrubFinance`; `SmsError`-style safe errors): `sms:createTeacher`,`sms:createStaff`,`sms:createSchool`,`sms:getOrganizations`,`sms:createStudent`,`sms:createClass`,`sms:createParent`,`sms:updateRoster`; `sms:createFinance`,`sms:getFinance`,`sms:createExpense`,`sms:getExpenses`,`sms:createVendor`,`sms:getVendors`,`sms:getReconciliation`,`sms:recordTuitionPayment`,`sms:calculatePay`,`sms:getPayroll`,`sms:exportPayroll`,`sms:staffCheckIn`,`sms:staffCheckOut`,`sms:getStaffAttendance`,`sms:importSpreadsheet`,`sms:exportData`,`sms:exportBackup`,`sms:exportGradebook`,`sms:getPortal`,`sms:getGrades`,`sms:submitGrade`,`sms:setPeriodStatus`,`sms:getPeriods`,`sms:staffTemplateXlsx`.
- **`sms:getPortal` hardened `can`**: authz server-side; client `role`/`uid` not trusted; `role` selects read-only view only; no finance leak. **`sms:getFinance` scrubbed `scrubFinance`.**
- **Finance (approach A):** `app/finance.mjs` `createFinanceRecord` `FINANCE_TYPES=charge|payment|credit|refund`; explicit; **no negative except `credit`/`refund`**; NaN/Infinity rejected; **round2**; `student_id`; additive `school_id,party_type,party_id,invoice_id,vendor_id,staff_id,period,source,created_by,audit_id,account_tag,currency,linked_attendance_id,disbursement,tax_withholding`; `disbursement='not_processed'`; `tax_withholding='not_calculated'`; no secrets; `studentBalance`,`totals`,`aging`,`byPeriod`,`byAccountTag`. `app/chart-of-accounts.mjs` `ACCOUNT_TAGS` (not legal chart; not double-entry). `app/finance-period.mjs` `period`+`PERIOD_STATUSES`+`loadClosedPeriods`+`assertPeriodOpen` closed no silent edit; persisted `periods`; `sms:setPeriodStatus`/`sms:getPeriods`; `/audit` `appendFinanceAudit`; `app/finance-audit.mjs` `createFinanceAudit` `audit_id` server-side `created_by` default `local-admin`. **`app/finance-reconciliation.mjs` `reconcile` `{matched,unmatched,reconciling,balanced}` not forced zero; unmatched; no double count; `sms:getReconciliation`; not legal/GAAP.** `app/finance-export.mjs` `financeToCsv`/`financeToXlsx` flat scalar round2 **`scrubFinance`**; gradebook XLSX+CSV `app/gradebook-export.mjs`. No secrets in CSV/XLSX/notes.
- **Staff CSV/XLSX import:** `app/data-import.mjs` `IMPORT_TYPES += staff,teachers,organizations,finance,payroll,staff_attendance,messages`; `importSpreadsheetAtomic`; `dryRun` no writes; `reject-on-error` default no partial; `mode='partial'` explicit; **backup before write**; no overwrite; no silent edits; unknown rejected; no secrets; `LocalFirestore.snapshot/restore/transaction`; **staff template** `staff-onboarding-template.csv` + `staff-onboarding-template.xlsx` (CSV + XLSX same headers; `sms:staffTemplateXlsx`) + **dry-run** + **backup**; `sms:importSpreadsheet`.
- **`staff_attendance`:** `app/staff-attendance.mjs` `{attendance_id,staff_id,school_id,check_in_at,check_out_at?,role,recorded_by,source}`; check-in/out; `hoursWorked`,`staffHours`; hours rounded 2; no negative; no pay change. **Payroll** `app/payroll.mjs` additive `attendance[]`,`school_id`,`period_start`,`period_end`,`approval_status`,`created_by`,`linked_attendance_ids`,`approved_by`; hours from `staff_attendance`; **no double count**; **no self-approval**; `disbursement='not_processed'`; `tax_withholding='not_calculated'`; no payment; `createExpense`,`createVendor`. `/staff_attendance` `/payroll`.
- **Server-only trusted:** `app/firebase-trusted.mjs` (separate Firebase; `firebase-admin` v14; verified token; server-side `can`; service-account chmod600 outside repo never printed; **not wired; not emulator-verified; no Firebase deploy**; no real-auth claim). `TRUSTED_SERVER_ONLY_COLLECTIONS`. `firestore.server-only.rules` `/grades` server-only + **`/finance`,`/payroll`,`/staff_attendance`,`/audit`,`/organizations` server-only (`allow read, write: if false`); no client read/write; default deny**. No payment keys; no secrets.
- **Not in this plan / separate later plans:** full double-entry GL; GAAP; tax; legal payroll; payment processing; disbursement; real auth/SSO/MFA; multi-tenant sync. No `class_id`; single grading authority `sms/grading.mjs`. 
- **Verification:** `node --test tests/*.test.mjs` (`npm test`); `npm run dist`; smoke `SMOKE=1 npx electron . --no-sandbox`; `git status` no secrets; commit `docs: honest onboarding/finance limits`. No new dep; no Firebase deploy; no push; no `git checkout`/reset/overwrite; no doc-only requirement (docs task runs same verification; TDD applies to code).

## Known caveats / not done
- No real Firebase project wired; `/grades` **server-only + trusted Firebase callable** recommended; trusted scaffold `app/firebase-trusted.mjs` + `firestore.server-only.rules` not emulator-verified; standalone `firestore.rules` needs separate Firebase; finance/payroll/`staff_attendance`/`audit`/`organizations` server-only in `firestore.server-only.rules`. 
- **Parent/student/teacher PORTALS IMPLEMENTED** (`app/portals.mjs` role-scoped read-only; teacher can grade; `sms:getPortal` hardened server-side `can`; `sms:createParent`; tested). **XLSX + CSV gradebook export IMPLEMENTED** (`app/gradebook-export.mjs`, ExcelJS; flat-scalar; `sms:exportGradebook`; `node --test` verified XLSX `PK` buffer + CSV; spreadsheet-compatible Excel/Google Sheets/LibreOffice). **Finance CSV/XLSX + `scrubFinance` + reconciliation IMPLEMENTED** (`app/finance-export.mjs`,`sms:exportData`,`sms:getReconciliation`; flat scalar; no secrets; not GAAP). 
- Task 4-6 SMS backlog in my earlier -scoped SMS plan are SEPARATE; this app is its own project. 
- finding-3-clause-2 parked; finding-1/2 residuals (from my SMS backend re-review); `isValidClass` minor; `Pasms*` rename done in THIS repo. 
- No push to no secrets; no legal guarantee. 

## Model limitation
- My model **cannot view images**; app verified via tests + rendered-DOM + no console errors + packaged-run smoke, not screenshots. Recommend a visual check by you.
