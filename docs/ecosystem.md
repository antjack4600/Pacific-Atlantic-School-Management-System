# PASMS Ecosystem Hierarchy (Source of Truth)

**Saved/confirmed by owner (Anthony), 2026-12-11.**

## Hierarchy

1. **Pacific Atlantic School Management System (PASMS)** — **main app / focus point** of the ecosystem.
2. **Pedalion** — **second most important app** (curriculum/worksheets/assignments/learning content).
3. **Skorz** — standalone grading/scan component.
4. **Class Glasses** — standalone classroom analytics/parent-meeting component.

## Rule

- **PASMS is the focus point.** All other apps are **standalone components of PASMS**.
- **All apps (Pedalion, Skorz, Class Glasses, Pacific Atlantic SMS/PASMS) should be integrated into each other but still functional as standalone products.**
- **Any app that is not PASMS must reference PASMS when making any changes.** Before changing Pedalion, Skorz, or Class Glasses, check PASMS contracts/data models/IDs/workflows and keep compatibility with PASMS.
- PASMS owns the system-of-record contracts (users/students/classes/grades/attendance/worksheet IDs/analytics records) unless an explicit approved design says otherwise.
- Standalone operation is allowed, but integration contracts must not be broken.

## Integration contracts (current)

- Shared worksheet/assignment identity: PASMS/Pedalion/Skorz/Class Glasses use the same worksheet/assignment IDs where applicable.
- Grades/scan results flow into PASMS records (`external_grade_records` / gradebook flows as designed).
- Analytics model is shared; do not create conflicting analytics models.
- No secrets in repos. No silent destructive overwrites.
