# School Onboarding + Finance Hardening Design

**Status:** Approved safe subset. User said “all now” + approved suggestions/recommendations. **No payment processing, no tax, no disbursement, no secrets, no legal/GAAP claims, no real-auth claim.**

## Intent + why

A new school can onboard staff/teachers with **minimal hand-entry**, safe **CSV/XLSX import**, no partial silent imports, no duplicate mess, and no data loss. Finance/HR can run **approach A** (not full double-entry yet): student money + expense/vendor + payroll records, chart-of-accounts **tags**, balances/totals/aging, period, audit, reconciliation, CSV/XLSX, role checks, **no payment**. 

## Goals

- Additive **staff/teacher onboarding** + **school** model.
- **Dry-run**, **backup**, **atomic import**, **dedupe**, **ID mapping**, **referential checks**, **no silent edits**, **no secrets**.
- `teacher_id` ↔ optional `uid`; `school_id`; `role`; `status`; `email`; `employment`.
- Keep current app working; **no Pedalion**; **no secrets**; no new paid service.
- **Approach A finance**; keep `app/finance.mjs`; extend flat-scalar records; **no payment processing**; no tax; no disbursement.
- Server-side **role checks** in this app where possible; **not claiming real multi-user auth**.
- **TDD**; `node --test`; no false claims; no pixel claims.

## Non-goals / anti-goals

- **No real payment processing**, bank transfers, Stripe/PayPal, tax, legal payroll, disbursement, parent-pay-provider. 
- **No tax/legal/GAAP certification**; no legal advice. 
- **No full double-entry GL now**; approach B separate plan. 
- **No real login/SSO/MFA/invites/emails now**; trusted Firebase is separate scaffold, not wired into Electron. 
- **No multi-tenant cloud sync/concurrency now**; `school_id` prepares it. 
- **No secrets** in app/repo/notes; service account chmod600 outside repo; no payment keys. 
- **No Pedalion**; nothing connected. 
- **No claiming “all issues solved.”** 

## Constraints

- Node ESM; no new dependency; ExcelJS already present. 
- `app/finance.mjs`, `app/payroll.mjs`, `app/data-import.mjs`, `app/electron/main.mjs`, `app/electron/renderer.*`, `sms/sms-types.mjs`, `firestore*.rules`. 
- **No `class_id` grade shape**; single **American grading authority** `sms/grading.mjs`. 
- Flat scalar **CSV/XLSX**; round2 money; no negative except explicit `credit`/`refund`; unknown extra fields rejected or preserved? reject unknown for security. 
- `ROLES=admin/teacher/student/parent`; adding `administration` alias not required; **server-side role** not client role. 
- Existing **uncommitted user changes** in repo must not be overwritten; read before edit. 

## Approaches considered

1. **A1 onboarding + data integrity first + A2 Approach A finance** *(chosen).* 
2. **A2 only** — not chosen; finance needs school/user links + server roles + atomic import. 
3. **Full double-entry + real auth + payment** — not chosen; hard lines + separate plan. 

## Data model (additive)

- `organizations`/`schools`: `school_id`,`name`,`created_at`; `school_id` optional on records. 
- `teachers`: `{teacher_id,name,subject_id,school_id?,uid?,email?,role?,status?,employment?,pay?,created_at?,updated_at?}`; `role='teacher'`. 
- `users`: `{user_id,email,role,...}`; `teacher_id`↔`uid`. 
- `staff_attendance`: `{staff_id,school_id,check_in_at,check_out_at?,role,recorded_by,source}`; no pay change here. 
- `finance`: existing `{record_id,student_id,amount,type,category,term,note,recorded_at}` + optional `{school_id,party_type,party_id,invoice_id,vendor_id,staff_id,period,source,created_by,audit_id,account_tag,currency,linked_attendance_id,disbursement,tax_withholding}`. 
- `payroll`: existing + optional `{school_id,period_start,period_end,linked_attendance_ids,approval_status,created_by}`. 
- `audit`: `{audit_id,school_id,entity,entity_id,action,actor,at,before?,after?}`. 
- `reconciliation`: `{reconciliation_id,school_id,account,period_start,period_end,opening_balance,closing_balance,matched_ids,unmatched_ids,status,note}`. 

## Builder calls

- **Atomic import:** snapshot before; validate all; write only if no errors; no partial; local `LocalFirestore` has no transaction yet → implement staged in-memory + restore-on-error or `importAtomic`. 
- **Dry run:** `{valid,errors,total,imported:0,dryRun:true}`. 
- **Backup:** export full backup before import; no secrets. 
- **Role:** `app/roles.mjs` `can(actor,action,resource)`; default deny; no client-claimed role; Electron currently `local-admin`; trusted Firebase later. 
- **Finance:** pure functions first; IPC second; renderer last. 
