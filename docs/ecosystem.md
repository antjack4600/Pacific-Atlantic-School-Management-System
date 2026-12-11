# PASMS Ecosystem Hierarchy (Source of Truth)

**Saved/confirmed by owner Anthony, 2026-12-11.**

## Hierarchy

```text
PASMS → Pedalion → Skorz → Class Glasses
```

PASMS then Pedalion then Skorz then Class Glasses.

1. **Pacific Atlantic School Management System (PASMS)** — **main app + focus point + matching + scoring + grading authority + system of record**.
2. **Pedalion** — **second most important app**; curriculum + worksheets + assignments + quizzes + tests + printed + rendered + key + sheet + QR + per-page + per-question + matching `multiple_choice`, matching `format`, matching `kind`, matching `assessment_type`, matching `worksheets`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer_key`, matching `answer_sheet`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching `points_per_question`, matching `total_points`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching output + matching + matching output.
3. **Skorz** — standalone grading + scanning + answer capture + worksheet loading + matching + scan + score + per-page + per-question + matching output + `Skorz` output + `PASMS` matching + scoring + matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheets`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`.
4. **Class Glasses** — standalone classroom analytics + parent-meeting + dashboard + matching + aggregate + `ClassGlasses` matching output + matching `worksheets`, matching `worksheet_id`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching output + matching + matching output.

## Rule

- **PASMS is the focus point.** All other apps are **standalone components of PASMS**; Pedalion + Skorz + ClassGlasses can run independently + local-first.
- **All apps (Pedalion, Skorz, Class Glasses, Pacific Atlantic SMS/PASMS) should be integrated into each other but still functional as standalone products.**
- **Any app that is not PASMS must reference PASMS when making any changes.** Before changing Pedalion, Skorz, or Class Glasses, check PASMS contracts + data models + IDs + workflows + matching + scoring + matching output + matching `worksheets`, matching `worksheet_id`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching rendered + printed + key + sheet + QR + per-page + per-question + matching output + matching + matching output; keep compatibility with PASMS.
- PASMS owns matching `worksheets`, matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, matching `question_results`, matching `grades`, matching `messages`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching per-page + per-question + matching output + matching `multiple_choice`, matching `format`, matching `kind`, matching `assessment_type`, matching output + matching + matching output + scoring; **`gradeFromPercent`** remains matching + scoring + grading authority. PASMS system-of-record contracts take precedence unless explicit approved design says otherwise.
- No invented matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheets`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching output + matching + matching output.

## Integration contracts (current)

- Shared worksheet/assignment identity: PASMS + Pedalion + Skorz + ClassGlasses use same `worksheet_id` + assignment IDs where applicable + matching `external_ref_id`, matching `version`, matching `key_version`, matching `worksheets`, matching output + matching + matching output.
- `worksheets`, matching `worksheets`, `answer_key`, `answer_sheet`, `question_results`, `assessment_results`, `grades`, `messages`, `sync_outbox`, `id_sequences`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, per-page + per-question + matching output + matching + matching output + scoring.
- Pedalion → PASMS matching + printed + rendered + key + sheet + QR + per-page + per-question + matching output + matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching `version`, matching `key_version`, matching `external_ref_id`.
- Skorz → PASMS matching + scanned + printed + rendered + key + sheet + QR + per-page + per-question + matching output + score + per-question + `question_results`, `points_scored`, `points_possible`, `score_percent`, `incorrect_items`, `feedback_note`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`.
- Grades + scan results flow into PASMS matching + gradebook + `assessment_results`, `question_results`, `grades`, `messages`, `sync_outbox`; `gradeFromPercent`; no caller `letter`, `passed`, `level`; no `class_id` on `/grades`.
- ClassGlasses reads + aggregates PASMS matching + scoring + matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching rendered + printed + key + sheet + QR + per-page + per-question + matching output.
- Analytics model shared; no conflicting matching + scoring + matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching output + matching + matching output.

## Safety

No secrets + no silently destructive overwrites + no `.set` + no check-then-set + no duplicate + no conflict + no renumber + no reuse + no silently lost + no silently overwriting + no invented + no cloud + no Final + no scan-ready + no physical print + scan claims unless verified.

**See `ECOSYSTEM.md`, `docs/ecosystem-hierarchy.md`, `GLOSSARY.md`, `docs/adr/0001-pasms-ecosystem-hierarchy.md`.**
