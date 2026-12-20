# PASMS Data Retention Schedule (draft)

> Not legal advice. Periods are PASMS defaults; a school may ask for shorter or longer ones
> where law allows. Version 0.1 · 2026-12-20

| Data | Where | Default retention | Then |
|---|---|---|---|
| School account (name, city, contact email, username, password hash) | trusted backend / local store | while the account is active | deleted on account deletion (after request review) |
| Staff, student, parent records (names, usernames, roles, links) | trusted backend / local store | while the account is active | deleted with the school |
| Grades, attendance, messages, finance entries | trusted backend / local store | while the account is active (school records belong to the school) | deleted with the school, or exported by the school first |
| Audit entries (`/audit`) | trusted backend | 7 years after the event (financial-accountability default) | deleted |
| Backup copies (local `backups/` dir) | school devices | 30 days rolling (operator may keep less) | deleted |
| Session tokens | memory only (desktop) / sessionStorage (website tab) | 1 hour (Firebase ID token lifetime) or tab close | destroyed |
| Email-confirmation and login codes | Firebase Auth | as set by Firebase (short-lived) | destroyed |
| Server logs (if enabled) | hosting | 30 days (claude-mem logs: `CLAUDE_MEM_LOG_RETENTION_DAYS=30`) | deleted |
| Deletion requests | school record | kept 12 months as proof of the request | deleted |

## Account deletion workflow (implemented)

1. A school administrator presses **Request account deletion** in Settings.
2. The request is recorded on the school record (`deletion_requested_at`).
3. The PASMS operator reviews it and deletes the school's data from the trusted backend and
   any backups within 30 days.
4. The school can export its data before deletion (CSV/XLSX export + backup export).

## Annual review

Review this schedule once a year and whenever a new data type or storage location is added.
