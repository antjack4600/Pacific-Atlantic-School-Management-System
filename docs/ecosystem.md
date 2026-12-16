# PASMS Ecosystem Hierarchy (Source of Truth)

**Saved/confirmed by owner (Anthony), 2026-12-11.**

## Hierarchy

```text
PASMS → Pedalion → Skorz → Class Glasses
```

PASMS then Pedalion then Skorz then Class Glasses.

1. **Pacific Atlantic School Management System (PASMS)** — **main app / focus point / system of record** (students, schools, classes, accounts, grades, matching worksheets/answer keys/sheets/question results/messages).
2. **Pedalion** — **second most important app** (curriculum, worksheets, assignments/quizzes/tests, rendered/printed key/sheet/QR outputs).
3. **Skorz** — standalone grading/scanning/answer-capture component.
4. **Class Glasses** — standalone classroom analytics/parent-meeting/visualization component.

## Rule

- **PASMS is the focus point.** All other apps are **standalone components of PASMS**; Pedalion, Skorz, and Class Glasses can run independently (local-first).
- **All apps (Pedalion, Skorz, Class Glasses, Pacific Atlantic SMS/PASMS) should be integrated with each other but still functional as standalone products.**
- **Any app that is not PASMS must reference PASMS when making any changes.** Before changing Pedalion, Skorz, or Class Glasses, check PASMS contracts/data models/IDs/workflows and keep compatibility with PASMS.
- PASMS owns the system-of-record contracts (users/students/classes/grades/attendance/worksheet IDs/analytics records) unless an explicit approved design says otherwise.
- Standalone operation is allowed, but integration contracts must not be broken.

## Integration contracts (current)

- Shared worksheet/assignment identity: PASMS/Pedalion/Skorz/Class Glasses use the same worksheet/assignment IDs where applicable (including `external_ref_id`, `version`, `key_version`).
- Grades/scan results flow into PASMS records (`external_grade_records` / gradebook flows as designed); `gradeFromPercent` remains the grading authority.
- Analytics model is shared; do not create conflicting analytics models.
- No secrets in repos. No silent destructive overwrites.

**See also:** `ECOSYSTEM.md`, `docs/ecosystem-hierarchy.md`, `GLOSSARY.md`, `docs/adr/0001-pasms-ecosystem-hierarchy.md`.
