# PASMS Data Processing & School Official Agreement (draft)

> **Draft template - not legal advice.** Prepared by an AI assistant to be signed between
> PASMS and each school. Fill the bracketed fields and have counsel review before launch.
> Version 0.1 · 2026-12-20

Between:
- **School / Customer:** [SCHOOL LEGAL NAME], [ADDRESS] ("School")
- **Provider:** [PASMS LEGAL ENTITY], [ADDRESS] ("PASMS")

## 1. Purpose and roles

The School uses PASMS (Pacific Atlantic School Management System) to manage student, staff,
class, grade, attendance, message and finance records.

- For **student records and other education records**, the School is the controller (and,
  under FERPA, the education agency or institution). PASMS acts as a **processor/service
  provider** and, where applicable, a **"school official"** under 34 CFR § 99.31(a)(1).
- For **website and account data** (school contact email, usernames), PASMS is the controller
  as described in the [Privacy Policy](../../website/privacy.html).

## 2. Scope of processing

Subject matter: hosting and operating the PASMS software for the School.
Duration: while the School's account is active plus the retention period in
[RETENTION_SCHEDULE.md](./RETENTION_SCHEDULE.md).
Nature: storage, retrieval, computation (grading, attendance, reports), export, backup.
Data categories: student and staff names, usernames, roles, classes, grades, attendance,
messages, finance entries, parent links. Passwords are stored only as salted scrypt hashes.
Purpose: only to provide the service to the School.

## 3. PASMS obligations

1. Process personal data **only on the School's documented instructions** - the use of the
   service itself is the instruction.
2. Do **not** sell, rent, share or use student data for advertising, profiling or any
   secondary purpose. No data is used to train models.
3. Ensure personnel who access the data are bound by confidentiality.
4. Implement technical and organisational measures: server-side role checks, verified
   identity tokens, tenant (school) scoping, audit records, hashed passwords, strict
   content security policy, encrypted transport (HTTPS) in production.
5. Assist the School with data subject requests (access, correction, deletion, export) -
   the app has export and account-deletion request flows.
6. Assist with data protection impact assessments and breach notifications where required.
7. Delete or return data at the end of the agreement (see retention), except where law
   requires keeping it.

## 4. Subprocessors

The current list is in [SUBPROCESSORS.md](./SUBPROCESSORS.md). The School is notified of
changes; it may object on reasonable grounds.

## 5. International transfers

Where data leaves the EEA/UK/Swiss region, the parties rely on the transfer mechanism named
by PASMS (SCCs or an adequacy decision), as described in the Privacy Policy.

## 6. Security incidents

PASMS notifies the School without undue delay (target: 72 hours) after becoming aware of a
personal-data breach, per [INCIDENT_RESPONSE.md](./INCIDENT_RESPONSE.md), and cooperates on
the notification to affected people or authorities.

## 7. FERPA terms (US schools)

PASMS will:
- perform only the services the School would otherwise use its own staff for,
- not re-disclose education records except as permitted or required,
- maintain, use and disclose records only as permitted by FERPA and the School's instructions,
- be under the School's direct control regarding the use and maintenance of the records.

The School is responsible for the annual FERPA notification and for determining who has a
legitimate educational interest.

## 8. COPPA terms (US children under 13)

Where the service is used for children under 13, the School represents it has obtained the
required parental consent (or that consent is handled by the School) and provides the notice
in [SCHOOL_NOTICE_AND_CONSENT.md](./SCHOOL_NOTICE_AND_CONSENT.md). PASMS does not knowingly
collect data directly from children outside of the School's use of the service.

## 9. Liability and term

This agreement follows the main Terms of Service for liability, termination and notices.
It ends when the School's account is deleted (plus retention), or as agreed in writing.

**Signatures**

| | School | PASMS |
|---|---|---|
| Name | | |
| Title | | |
| Date | | |
