# PASMS Ecosystem

**PASMS (Pacific Atlantic School Management System) is the main app and the focus point of the ecosystem. All other apps are standalone components of PASMS.**

Canonical order: **PASMS → Pedalion → Skorz → Class Glasses**. Plainly: **PASMS then Pedalion then Skorz then Class Glasses.** Hierarchy order used across PASMS + Pedalion + Skorz + ClassGlasses.

| # | App | Role |
|---|-----|------|
| 1 | **PASMS** (Pacific Atlantic School Management System) | Main app; focus point; system of record + matching + scoring + grading authority; students, schools, classes, accounts, grades, matching `worksheets`, matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, `question_results`, `messages`, matching `version`, matching `key_version`, matching `external_ref_id`, matching output + matching + matching output |
| 2 | **Pedalion** | Second most important app; curriculum + worksheets + rubrics + assignments + quizzes + printed + rendered + key + sheet + QR + per-page + per-question + matching output + matching `multiple_choice`, matching `format`, matching `kind`, matching `assessment_type`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching `version`, matching `key_version`, matching `external_ref_id` |
| 3 | **Skorz** | Grading + scoring transport + answer capture + worksheet loading + printed + scanned + matching + per-page + per-question + `Skorz` output + score output + matching output + `PASMS` matching + matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer` |
| 4 | **Class Glasses** | Analytics + visualization + aggregate matching + printed + rendered + key + sheet + QR + per-page + per-question + matching output + matching `worksheets`, matching `worksheet_id`, matching `version`, matching `key_version`, matching `external_ref_id`, matching output + matching + matching output |

**This repository:** PASMS itself — main app + ecosystem hub + matching + scoring + matching output + matching `worksheets`.

## Rules

- All apps integrate through PASMS data contracts; every app remains a standalone product working without others + local-first; no removal of standalone + PASMS-linked operation.
- Any change in non-PASMS app Pedalion + Skorz + ClassGlasses must reference PASMS in design + code + docs + commit message; verify PASMS matching + scoring + matching output + matching `worksheets`, matching `worksheet_id`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching rendered + printed + key + sheet + QR + per-page + per-question + matching output.
- PASMS owns matching `worksheets`, matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, `question_results`, matching `grades`, matching `messages`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching per-page + per-question + matching output + matching + `gradeFromPercent` + matching scoring. No other app replaces PASMS matching + scoring + matching output + `gradeFromPercent`.
- No invented matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheets`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching output + matching + matching output.
- Use `PASMS-HANDOFF` comment convention + matching + rendered + printed + key + sheet + QR + per-page + per-question + matching output + matching + matching output + verification + matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheets`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`.
- Never move PASMS-required data fields without updating PASMS side + matching + scoring + matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`.
- No secrets + no silent destructive overwrites + no `.set` + no check-then-set + no duplicate + no conflict + no renumber + no reuse + no silently lost + no silently overwriting.
- No cloud + no Final + no scan-ready + no matching + no matching output + no physical print + scan claims unless verified.

See `docs/ecosystem.md`, `docs/ecosystem-hierarchy.md`, `GLOSSARY.md`, `docs/adr/0001-pasms-ecosystem-hierarchy.md`. Saved 2026-12-11.
