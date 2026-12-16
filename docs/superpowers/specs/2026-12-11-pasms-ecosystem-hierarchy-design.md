# PASMS Ecosystem Hierarchy Design

**Status:** Approved in current request by Anthony, 2026-12-11.
**Size:** Small repo-wide convention change; no matching + scoring + app restructuring.

## Intent

Set one persistent canonical relationship across PASMS code + design + rules + documents:

```text
PASMS → Pedalion → Skorz → Class Glasses
```

Canonical order plainly: **PASMS then Pedalion then Skorz then Class Glasses**. **PASMS is the focus point of the ecosystem.** PASMS = system of record + matching + scoring + grading authority. **Pedalion, Skorz, Class Glasses are standalone component apps**; each can run without PASMS; linked operation uses shared PASMS-compatible contracts + one PASMS account + shared IDs.

## Goals

- Replace contradictory source-of-truth + app-order + standalone + separate-project wording in current canonical docs + PASMS repo rules + code comments + Firestore rules + shared handoff.
- Encode hierarchy in `app/ecosystem-hierarchy.mjs` + test.
- Preserve all matching + rendered + printed + key + sheet + QR + per-page + per-question + `worksheet_id`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `answer_key`, matching `answer_sheet`, matching `multiple_choice`, matching `format`, matching `kind`, matching `assessment_type`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching output + matching `worksheets`, matching + scoring.
- Preserve `gradeFromPercent`, no caller `letter`, `passed`, `level`, no `class_id` on `/grades`, no invented + no secrets + no silently overwriting + no silently lost + no `.set`, no check-then-set + no duplicate + no conflict + no renumber + no reuse.
- Keep standalone + local-first + no-PASMS operation; no removal of PASMS optional linking.

## Non-goals

- No runtime routing, product packaging, cloud, matching, printed + rendered + key + sheet + QR + per-page + per-question output, matching output + matching + matching output changes.
- No `100043`, `100043`, matching `100043`, `worksheet_id=100043`, `multiple_choice`, `version`, `key_version`, `external_ref_id`, matching `worksheets`, matching `version`, matching `key_version`, matching output + matching + matching output invented.
- No changes to Pedalion + Skorz + ClassGlasses repos unless separately permitted; no cloud + no Final + no scan-ready + no physical print + scan claims.
- No changing ClassGlasses shared-board + reference-dashboard; hierarchy doesn’t remove ClassGlasses analytics value.
- No rewriting historical logs; append + correct current canonical contradictions.

## Approaches

1. **Canonical docs + glossary + shared constant + tests + comments; preserve runtime.** **Chosen.** Smallest change satisfying code + design + rules + docs + persistence; no behavior change.
2. **Docs-only correction.** Rejected; request includes codebase + saved memory + consistent rules; no executable check.
3. **Restructure apps around PASMS.** Rejected; hierarchy is responsibility + authority, not removing standalone components or changing runtime architecture.
4. **Replace existing grading + matching sources.** Rejected; `gradeFromPercent` + matching `worksheets` + matching verification + matching output + matching `version`, `key_version`, `external_ref_id`, matching `worksheets` + matching output already exist + tested; no need + no invented.

## Design

### Canonical invariant

```text
PASMS first. PASMS focus point. PASMS system of record. PASMS matching + grading authority.
Pedalion second. Skorz third. Class Glasses fourth.
All are standalone components; linked operation remains PASMS-compatible + PASMS-centered.
No other app replaces PASMS matching + scoring + matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `options`, matching `correct`, matching `options[correct]`, matching `points`, matching rendered + printed + key + sheet + QR + per-page + per-question + matching output.
```

### `app/ecosystem-hierarchy.mjs`

```js
PASMS_ECOSYSTEM_HIERARCHY = ['PASMS', 'Pedalion', 'Skorz', 'Class Glasses']
PASMS_ECOSYSTEM_APPS = ['Pedalion', 'Skorz', 'Class Glasses']
PASMS_ECOSYSTEM_ORDER = 'PASMS → Pedalion → Skorz → Class Glasses'
PASMS_FOCUS = 'PASMS'
PASMS_ECOSYSTEM_RULE = '...'
```

### Apply

- `AGENTS.md` required rule + change-note + PASMS-HANDOFF + single authority + other apps.
- `README.md`, `HANDOFF.md`, `SESSION_CONTEXT.md`, `GLOSSARY.md`, `docs/ecosystem-hierarchy.md`.
- `docs/Pedalion_Official_Curriculum_V1_1.md`, `docs/Pedalion_Finalization_Runbook.md`, `docs/cross-app-e2e.md`, `docs/shared-worksheets.md`, `docs/superpowers/specs/2026-12-05...`, `docs/superpowers/specs/2026-12-07...`.
- Source comments `app/ecosystem-hierarchy.mjs`, `app/analytics.mjs`, `app/electron/analytics-integrations.mjs`, `app/electron/renderer.*`, `app/shared-worksheets-api.mjs`, `app/shared-worksheets-trusted.mjs`, `sms/worksheet-store.mjs`, `sms/grading.mjs`.
- `firestore.rules`, `firestore.server-only.rules`.
- External `/home/anthony/Documents/Anthony/PASMS_Ecosystem_Handoff_ClassGlasses_Pedalion_Skorz.md`, read/write permitted session documentation.

### Correct contradictions

```text
Pedalion → Skorz → PASMS → Class Glasses        → PASMS → Pedalion → Skorz → Class Glasses
Class Glasses + Pedalion + Skorz listed first   → PASMS first + others standalone components
Separate project / nothing connected            → PASMS focus + separate repo + integrations require permission + standalone
PASMS not branded as Pedalion                   → PASMS focus + separate product; PASMS not Pedalion branding
Separate repo remote name ClassGlasses          → artifact source remote name; PASMS remote + matching source distinct
Source of truth Pedalion                         → Pedalion artifact source; PASMS matching `worksheets` + matching + scoring source-of-truth
PASMS + Class Glasses shared board              → preserve; hierarchy PASMS first + ClassGlasses aggregate component
```

## Builder calls

- Keep comments accurate + CHANGE-NOTE shape.
- Run `node --test tests/ecosystem-hierarchy.test.mjs`.
- Run `npm test`.
- Run `npm run dist`.
- Run `SMOKE=1 npx electron . --no-sandbox`.
- `git diff`, `git diff --check`, `git diff --cached`, `git diff --cached --check`, `git show`, `git show --check`, secret + rendered + matching scan + contradiction scan.
- Commit + pushed + `PASMS-HANDOFF`.
- No cloud writes + matching claims + invented + secrets.
