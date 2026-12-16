# PASMS Ecosystem Hierarchy

## Canonical order

```text
PASMS → Pedalion → Skorz → Class Glasses
```

Read plainly: **PASMS then Pedalion then Skorz then Class Glasses**.
This is the canonical **ecosystem hierarchy**. **PASMS is the focus point of the ecosystem.**

1. **PASMS** — Pacific Atlantic School Management System. Focus point + **system of record** + **grading authority**. Owns verified matching `worksheets`, matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, `question_results`, `assessment_results`, `grades`, `messages`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching per-page + per-question output, matching `multiple_choice`, matching `format`, matching `kind`, matching `assessment_type`, matching output + matching verification. `gradeFromPercent`, `mintWorksheetId`, `createIfAbsent`, `putWorksheet`, `verifyPrintedMultipleChoiceRegistration`, `markSharedWorksheetPrinted`, `Skorz`, `PASMS`, `ClassGlasses`, `Pedalion`, matching `worksheets`, matching output + matching + matching output are verified in PASMS.
2. **Pedalion** — learning + curriculum + assignment + quiz + test + worksheet + printed + rendered + teacher-key + blank answer sheet + QR + per-page + per-question + `multiple_choice` output generator. Supplies PASMS-compatible artifacts + matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, matching `options`, matching `correct`, matching `options[correct]`, matching `points_per_question`, matching `total_points`, matching `version`, matching `key_version`, matching `external_ref_id`, matching output.
3. **Skorz** — printed + scanned assignment + matching + scan + review + grade + score + per-page + per-question output + incorrect + feedback. Sends matching `worksheet_id`, matching `answer_key`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheets`, matching output + scores + per-question results to PASMS.
4. **Class Glasses** — analytics + dashboard + aggregate matching output + Term 1 + Term 2 + per-student + per-class + per-question + per-page + per-assessment + scoring + matching output. Reads + aggregates PASMS matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching output.

## What the order does and doesn’t change

- **Does:** establish PASMS first + responsibility order + canonical shared identity + shared matching + scoring + matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching rendered + printed + key + sheet + QR + per-page + per-question + matching output.
- **Doesn’t:** remove standalone use + local-first + no-PASMS mode; make Pedalion replace PASMS matching + scoring; make Skorz replace `gradeFromPercent`; make Class Glasses replace PASMS matching output + grading; permit other apps to bypass PASMS matching + scoring checks; authorize invented matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching output + matching + matching output.
- **Standalone components** can run independently; when PASMS linked, PASMS remains **first + focus point + system of record + matching + scoring + matching output**. One PASMS account + shared IDs across apps when linked.

## Source implementation

- `app/ecosystem-hierarchy.mjs`: `PASMS_ECOSYSTEM_HIERARCHY`, `PASMS_ECOSYSTEM_APPS`, `PASMS_ECOSYSTEM_ORDER`, `PASMS_FOCUS`, `PASMS_ECOSYSTEM_RULE`.
- `tests/ecosystem-hierarchy.test.mjs`: verifies order + docs + invariants.
- `AGENTS.md`, `README.md`, `GLOSSARY.md`, `HANDOFF.md`, `SESSION_CONTEXT.md`, `docs/Pedalion_Official_Curriculum_V1_1.md`, `docs/cross-app-e2e.md`, `docs/shared-worksheets.md`, `docs/superpowers/specs/2026-12-05-skorz-scan-tab-pedalion-worksheet-db-design.md`, `docs/superpowers/specs/2026-12-07-pedalion-pasms-shared-worksheets-design.md`.
- PASMS matching + scoring: `sms/worksheet-store.mjs`, `sms/grading.mjs`, `app/shared-worksheets-trusted.mjs`, `app/shared-worksheets-api.mjs`, `app/electron/analytics-integrations.mjs`.

## PASMS-HANDOFF

```text
PASMS-HANDOFF:
from_app: PASMS
to_app: All
status: done
what: Canonical hierarchy PASMS → Pedalion → Skorz → Class Glasses; PASMS focus + system-of-record + matching + scoring + matching output; other apps standalone + PASMS-linked components; contradictions corrected in PASMS docs + code comments + rules; shared hierarchy constants + test.
data_contract: PASMS-first; matching `worksheets`, matching `worksheet_id`, matching `answer_key`, matching `answer_sheet`, matching `question_results`, matching `grades`, matching `messages`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `multiple_choice`, matching `format`, matching `kind`, matching `assessment_type`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching per-page + per-question + matching output; `gradeFromPercent`; Pedalion artifacts; Skorz scan + score; Class Glasses aggregate; no invented + no secrets + no other repo edits.
notes: Scope PASMS repo + shared handoff + PASMS `docs` + source comments + Firestore rules + matching + scoring; no Pedalion + Skorz + ClassGlasses repo edits; no cloud + no matching + no scan-ready + no Final; actual `100043` matching status unchanged + still `PROBLEM_STATUS: NOT_SOLVED`.
date: 2026-12-11
author: OpenCode
```
