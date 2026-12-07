# PASMS Code Notes Convention

PASMS = Pacific Atlantic School Management System. Keep notes short, readable, current, and secret-free.

## Required in-code `CHANGE-NOTE` blocks

For every source change, add or update a readable comment block at the top of the changed source file, or immediately above the changed section. Use this shape (HTML comments in `.html`, `/* ... */` in `.css`, `//`/`/* ... */` in `.js`/`.mjs`; no comments in JSON unless supported—then use a sibling note):

```txt
CHANGE-NOTE 2026-12-07
CHANGED: What changed in this session.
CURRENT-GOAL: The current task/goal this change serves.
OTHER-APPS: What Class Glasses / Skorz / Pedalion / other apps need to know; use "none" if irrelevant.
PEDALION-ATTENTION: Specific work for Pedalion, shared contract changes, blocked integration, or "none".
VERIFY: Exact check(s): tests, packaged smoke, etc.
```

**Pedalion attention:** mark `PEDALION-ATTENTION`, not vague `TODO`, whenever code needs Pedalion work. Include which app (Pedalion), which contract/data/UI/CSS is affected, current PASMS status, and what Pedalion must do. Do not silently change Pedalion. If no Pedalion attention, write `PEDALION-ATTENTION: none`.

**Other apps:** Class Glasses, Skorz, Pedalion, and PASMS are standalone apps but planned PASMS integrations. Notes must make changed interfaces, schemas, CSS/UI patterns, grading authority, shared `worksheet_id`, shared styling/theme hooks, and staged goals explicit. Do not claim integration exists unless verified.

**Single authority:** PASMS `sms/grading.mjs` `gradeFromPercent` remains the only PASMS grading authority. Skorz output must re-enter PASMS; Pedalion worksheets/keys must not replace it. No grade `class_id`. No secrets. No payment. No other-project changes.

**Hygiene:** Keep notes accurate; replace stale notes; do not leave generated output, logs, temporary smoke scripts, keys, tokens, personal data, or student data in repo. Temporary `/tmp` checks are not repo changes. Before finishing: `node --test tests/*.test.mjs`, `npm run dist`, packaged `SMOKE=1`, `git diff --check`, `git add -A`, commit. User asked commits, not pushes; do not push/merge unless explicitly requested.

## PASMS ecosystem `PASMS-HANDOFF` notes

Read `/home/anthony/Documents/Anthony/PASMS_Ecosystem_Handoff_ClassGlasses_Pedalion_Skorz.md`. Build standalone components but keep PASMS data contracts compatible. For work in one app requiring another app, leave a `PASMS-HANDOFF` block near the integration point or in `docs/integration-notes.md`:

```txt
PASMS-HANDOFF:
from_app: <Class Glasses|Pedalion|Skorz|PASMS>
to_app: <Class Glasses|Pedalion|Skorz|PASMS|All>
status: <needed|in-progress|done|blocked>
what: <what was done or what is needed>
data_contract: <fields/endpoints/events/IDs involved>
notes: <assumptions, edge cases, or exact next step>
date: YYYY-MM-DD
author: <model/agent name>
```

**PASMS ecosystem rules:** one PASMS account/identity across apps (`pasms_user_id`, `role`, `school_id`, `student_id`, `teacher_id`, email/username); attach IDs + `source_app` + `external_ref_id` + `school_id` + `student_id` when available. **Pedalion → PASMS** scores include `source_app="pedalion"`, `assessment_name`, `assessment_type`, `subject`, `term`, `points_scored`, `points_possible`, `percent`, `date_taken`, `external_ref_id`; if no linked student, keep local + `sync_pending`. **Skorz → PASMS** scans include `source_app="skorz"`, `assignment_name`, `subject`, `term`, `score`, `points_possible`, `percent`, `scanned_at`, `external_ref_id`, `incorrect_items[]`, `feedback_note`; update gradebook + send student-visible feedback. **Class Glasses analytics** uses `classes`, `students`, `records(term, assessmentName, pointsScored, pointsPossible)`, `summaries`; match metric definitions. PASMS + Class Glasses share board. **PASMS empty state:** no enrolled schools/students → no analytics; clear empty state; no fake/sample data unless explicitly marked demo. **Final grade:** Term 1 + Term 2; Term 3 excluded until started.
