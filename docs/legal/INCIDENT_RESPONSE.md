# PASMS Security Incident Response (draft)

> Not legal advice. Operational procedure for PASMS; schools have their own obligations.
> Version 0.1 · 2026-12-20

## 1. What counts as an incident

Suspected or confirmed: unauthorized access to school data, lost/stolen device with data,
credential compromise, malicious code, accidental disclosure (e.g. wrong export recipient),
or a backend misconfiguration exposing another school's records.

## 2. Steps

| Step | Who | Target | What |
|---|---|---|---|
| 1. Report | Anyone | immediately | Contact the PASMS operator (see below) or open a private issue. Do not paste student data into chat. |
| 2. Triage | PASMS operator | 24 h | Confirm scope: which school(s), which data, how many people. Preserve evidence (logs, audit entries). |
| 3. Contain | PASMS operator | 48 h | Revoke sessions/keys, disable affected accounts, isolate devices, rotate credentials. |
| 4. Assess | PASMS operator + School | 72 h | Risk to affected people; whether it is a "personal data breach" / FERPA incident. |
| 5. Notify | PASMS operator notifies the School | 72 h | The School decides on notifying parents/students; PASMS supports authority notifications (GDPR Art. 33/34; US state breach laws; FERPA). |
| 6. Recover + fix | PASMS operator | as needed | Patch the root cause, restore from backups if needed. |
| 7. Post-mortem | PASMS operator | 14 days | Short written record: what happened, impact, fix. |

## 3. Who to contact

- PASMS operator: Anthony Jackson - AntJack4600@gmail.com - [PHONE optional]
- School administrator: the school's own contact (from the school account email).

## 4. What to record (incident log)

- Date/time detected and by whom; what was affected; school(s) and approximate number of
  people; containment actions; notifications sent (to whom, when); root cause and fix.

## 5. Legal references

- GDPR Art. 32-34 (security, notification of the supervisory authority, communication to data
  subjects); FERPA breach-of-security rules (34 CFR 99.31/99.32); US state breach-notification
  laws; COPPA (children's data gets priority handling).
