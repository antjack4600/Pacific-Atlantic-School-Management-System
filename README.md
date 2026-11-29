# Pacific Atlantic School Management System

Separate project. **Not a Pedalion product.** Nothing here is connected to Pedalion Edtech (a separate project); any Pedalion integration is optional and requires explicit permission.

## Status

Phase-1 SMS core (seeded from build progress). **No secrets in repo.**

- `sms/grading.mjs` — single American grading authority (`gradeFromPercent`, `aggregatePercent`); fail <70; C 70–79; B 80–89; A 90–100; round to 1 decimal before band; `passed` = rounded >= 70. No grade path bypasses it.
- `sms/sms-types.mjs` — Phase-1 Firestore shapes + validators (`/users`,`/classes`,`/subjects`,`/attendance`,`/grades`; grade `letter`/`passed`/`level` re-derived; `isValidGrade`).
- `sms/sms-store.mjs` — `createGradeStore`; `submitGrade` / `getGrades`; per-class teacher scoping + roster; admin full; trusted server-auth; read re-validation. Ruled shape carries **no `class_id`**.
- `sms/sms-api.mjs` — `createSmsApi`; server-authoritative actor from `/users` (+`/parents`); `SmsError`. **Must be wrapped as a trusted callable** (verified `ctx.auth`); `/grades` writes should be server-only in production.
- `website-sms-grades.js` — client hook `window.PedalionSmsGrades`; **does not forward client `auth`**. (Note: filename currently `Pedalion*`; rename before shipping as a non-Pedalion product.)
- `firestore.rules` — standalone SMS rules (separate Firebase project required; not emulator-verified here).
- `tests/` — `node --test`. Run `npm test`.

## Platform plan

Electron desktop app (sellable). Separate website required. Pedalion quiz scores → gradebook is optional/later with permission.

## Skills used

Honestly applied: superpowers brainstorming/test-driven-development/subagent-driven-development; modern-web-guidance; webapp-testing; (+ planned web-design-guidelines/taste-skill/responsive-design/accessible-animation/security-review).

## Known caveats (carried, not blocking)

- finding-3-clause-2 parked: no-roster read==write parity; read scoped-to-own + rostered/grade-present.
- Trusted Firebase callable + `/grades` server-only recommended; not wired/emulator-verified.
- Spreadsheet export XLSX+CSV not yet implemented (gradebook data is flat-scalar export-compatible).
- `isValidClass` `student_ids` element validation minor.
- Client hook name `PedalionSmsGrades` reflects history; rename before non-Pedalion release.
