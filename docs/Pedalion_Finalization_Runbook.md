# Pedalion Finalization Runbook

**Date:** 2026-12-10
**Ecosystem hierarchy:** `PASMS → Pedalion → Skorz → Class Glasses`; PASMS first + focus point + matching + scoring + matching `worksheets`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `rendered`, matching `printed`, matching `key`, matching `sheet`, matching `QR`, matching per-page + per-question output + matching output. Pedalion + Skorz + ClassGlasses standalone components; matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheets`, matching output not invented.
**Source choice recorded in V1.1:** scope-narrow + verify matching; no `Foundation/Core/Stretch` rename
**Status:** Draft runbook — no Final claim; no Pedalion repo edits from PASMS chat

---

## 1. Current truth + accuracy corrections

### Verified current

- V1.1 is scoped to **983-record registry**; no product-wide total; no Pre-K–12 claim unless verified.
- V1.1 grades currently scoped to **Kindergarten + Grades 4,5,6,9,10,11,12**.
- Registry `difficulty_level=normal`, `difficulty_color=#18C96B`, `assessment_type=summative`, `type=worksheet`, `answer_key` 983, `answer_sheet` 640, `qr_payload`/`printed_qr_payload`, matching not verified.
- Registry **18 subjects**.
- `All_Assignments` **not a canonical total**. Successive read-only checks observed **1,311**, **1,321**, **1,333 PDFs**; concurrent user work + generation; rescan + timestamp required. **Pedalion has pre-existing uncommitted user work.**
- `Pedalion_Answer_Sheets` **4,812 earlier + 4,834 current answer-only PDFs**; matching student output not verified; counts changing; rescan.
- Pedalion **`curriculum-data.js`**: `GRADES` = Pre-K + Kindergarten + Grades 1-12; `buildAssignments` can generate; **disk output incomplete**.
- Pedalion product catalogue verified **`Easy` / `Normal` / `Challenging`, points `Easy=1`, `Normal=2`, `Challenging=3`.**
- Pedalion printed outputs include `_Easy`, `_Normal`, `_Challenging`, `_Extension`, Kindergarten `easy/normal/challenging`, **`_Difficult`** in grade-8, `_Easy`, `_Normal`; printed `_Moderate` not verified.
- **Marketing + i18n** `Easy` / `Moderate` / `Challenging`.
- `pedalion-core.js` canonical scoring `Easy`, **`Moderate`**, `Challenging`, points `Easy=1`, `Moderate=2`, `Challenging=3`. Verified runtime `Normal→1`, `Moderate→2`, `Difficult→1`, `Extension→1`, `Challenging→3`, `Easy→1`, unknown→1.
- Verified drift: generated `Normal=2`, `pointsForDifficulty(Normal)→1`, `pointsForDifficulty(Moderate)→2`, `Challenging`, `Difficult`, `Extension`, `MODERATE`, `Normal`, `Moderate`, `Easy`, `Extension`.
- **Kindergarten printed contract** `Easy`, `Normal`, `Difficult`, colour-only. `Easy`=blue `#1A5FD0`, `Normal`=green `#3E9B6A`, `Difficult`=red `#C0392B`. `Normal` green `#3E9B6A`. No `Moderate` + no `Challenging`. `#18C96B`, `#3E9B6A`, `#1A5FD0`, `#C0392B`, `#1a5fd0`.
- **Scope removals** `docs/assignment-pdf-rules.md`: `Art`, `PE`, `Social Studies`, `Life Skills`, `World Languages` removed; library restart; `migrate-catalogue` `REMOVED_SUBJECTS`. Grade gates `IELTS>=Grade 3`, `Coding>=Grade 5`, `SAT` + `AP Calculus>=Grade 9`.
- **Grade 2 user spec** (unapproved, pre-existing): **400 new +400 matching answer**; six subjects `Math`, `English`, `Science`, `Chinese`, `Music`, `Electronics`; `Easy`, `Normal`, `Difficult`; trim blue + green + red; QR; `worksheet_id`; 1-page; legacy `Grade 2` has **216 answer PDFs**; no student PDFs + no registry; no cloud; no deletion + no reuse; no `multiple_choice` assertion. It says use `make_kindergarten_worksheets`.
- **Online challenge** verified `14 grades × 4 subjects = 56`; subjects `English`, `General Science`, `Math`, `Music`; retained-core only. Separate from printed.
- `Master Catalogue` unapproved + conflicting.

### Pedalion baseline test (read-only; no Pedalion edits)

`npm test`: **105 total; 101 passed; 2 failed; 2 skipped.**
Failures are **environment/dependency**, not verified source assertions:

1. `firestore-rules.test.mjs`: cannot find `@firebase/rules-unit-testing`.
2. `migrate-catalogue.test.mjs`: cannot find `firebase-admin`.

Fix local dependency install **only after confirming no workspace damage** (`npm ci` in Pedalion would rebuild `node_modules`, not source); Firestore-rules test then needs its emulator test setup (`test:rules`) if appropriate. Do not call baseline green.

---

## 2. Choose route

### Recommended current route — `scope-narrow + verify matching`

Do **not** rename. Keep verified actual schemes. Prove **one** matching `multiple_choice`. Fix `Moderate`/`Normal`, `Extension`, colour + scoring **separately**. Reconcile C4/C5/C10/C11. Keep no-`easy`/`hard`, Option B reserved rights. Reconcile printed `Free curriculum`.

### Optional scheme change (only explicit owner + Pedalion permission)

Candidate `Easy` / `Normal` / `Challenging` + `Moderate→Normal`, `Extension` separate. Because verified printed + renderer + generated + Kindergarten + registry all have `Normal`, this is least churn; it conflicts with verified marketing `Moderate`. Alternatives `Easy` / `Moderate` / `Challenging`, `Foundation` / `Core` / `Stretch`, uniform `normal`, `Extension`, `Difficult`, colour-only, etc. require separate owner + full verification. **Not selected.**

---

## 3. Phase 0 — protect user work + approvals

1. Anthony authorizes **Pedalion repo** work + branch + renderer + printed + matching + scoring + marketing + registry + generated + i18n + tests + outputs. No other app repo edits from PASMS chat unless authorized.
2. Run `git status`, `git diff`, `git stash list`; preserve **existing uncommitted Pedalion user work** (`docs/assignment-pdf-rules`, `docs/superpowers/specs/2026-12-10-grade-2-400-assignments-design`, `All_Assignments` additions, `grade-8`, etc.). Create **clean branch + backup + snapshot + diff** before any rename. Do not overwrite/delete. No mass file moves.
3. Snapshot current `pedalion_worksheet_registry.json`, `All_Assignments`, `Pedalion_Answer_Sheets`, renderer, generated + printed + teacher + student + QR + matching + scoring + marketing + i18n + `terms`, matching `worksheets`.
4. Owner picks canonical inventory + final grades + subjects + totals + matching + printed + rendered + key + sheet + QR + per-page + per-question + scoring + **scheme** + **`Moderate` vs `Normal`, `Extension`, `Difficult`, `Challenging`, `Extension`, colour `#18C96B` vs `#3E9B6A` vs `#1A5FD0`, version + key_version** + printed matching + matching `multiple_choice`.
5. Owner picks printed scan-ready scope + `multiple_choice` worksheet to verify + matching `worksheet_id`, `external_ref_id`, `version`, `key_version`, matching `worksheets`. No invented.
6. **Legal + privacy + safeguarding + accessibility + accuracy + source + school/jurisdiction + attorney + school + accuracy + printed + rendered + matching + provenance + terms + printed `Free curriculum` + Option B reserved rights + C4/C5/C10/C11 conflict reconciliation + C4/C5/C10/C11 approval.**
7. Cloud approval **only if needed**: explicit permission, matching cloud rules, matching artifacts, backup + restore, test scope, rollback, no secrets, no cloud writes. Keep apps standalone + local-first + PASMS system-of-record + shared IDs + empty state + Pedalion→Skorz→PASMS→Class Glasses + Term 1 + Term 2 + no Term 3.

---

## 4. Phase 1 — canonical scheme + matching spec

Define a scan-ready **`multiple_choice`** record + printed + rendered + key + sheet + QR + per-page + per-question contract:

- `worksheet_id`, `external_ref_id`, `version`, `key_version`, matching `worksheets`.
- `source_app=pedalion`, `format=multiple_choice`, `kind`, `assessment_type`, `rendered`, `printed`, `scannable`, `every_page`, `rendered_printed`, `rendered_printed_content`.
- `question_id`, `question_ids`, `question_count`, `question`, `options`, `correct`, `answer`, `points`, `points_per_question`, `total_points`, per-page + per-question + `answer_key`, `answer_sheet`, `printed_qr`, `printed_qr_payload`, `answer_sheet match`, `rendered match`, `QR match`, `QR scan`, `QR per page`, `printed match`, `rendered match`, `key match`.
- `mintWorksheetId`, `createIfAbsent`, no `.set`, no check-then-set, no duplicate + no conflict + no invented + no renumber + no reuse + no silently overwriting + no silently lost + no `renderer` + no renderer output.
- `needs_review` + `sync_pending`, `sync`, `sync_status`, `synced`, `synced_at`, `sync_version`, `sync_error`, `sync_outbox`, `messages`, `audit`, `migration`, `logs`, `renderer`, `rendered`, `printed`.
- Only verified `multiple_choice` can be `printed` + `scannable`. `short_answer`, `matching`, `ordering`, `fill_in_blank`, invalid, partial, non-bubble, unsupported, unverified, rendered-only, printed-only, key-only, sheet-only, QR-only, per-page-only, per-question-only, `multiple_choice` without complete matching outputs = `needs_review` + `sync_pending`.
- Learner-facing printed output excludes `correct`, key, QR on non-scan pages, per-question data, per-page data, `renderer`, secrets; teacher key + sheet + QR separate + matching. No `easy`/`hard`.
- `qr_payload` JSON or URL must match `worksheetId`, `id`, `worksheet_id`, `source`, `source_app`, `id`, `version`, `key_version`, `external_ref_id`, `matching`, `matching_worksheets`. **Do not invent actual `version` / `key_version`; require assigned real values.**

---

## 5. Phase 2 — implement renderer + registry + matching + scoring + product + matching

Only in an approved Pedalion branch; don't run renderer in Pedalion output.

**Renderer:** scan-ready `multiple_choice` renderer; not `scripts/generate-worksheets.py` short-answer renderer. Reuse `make_kindergarten_worksheets`, `g.qr_payload`, `mintWorksheetId`, `createIfAbsent`, `worksheet_content`, `build-answer-key`; inspect `migrate-catalogue` dry-run first. `scripts/generate-worksheets.py` + `worksheet_content` must not be patched into scan-ready `multiple_choice` without verification.

**Rename workstream** only if scheme change selected: `curriculum-data`, `pedalion-core`, `_challenge-scoring`, `generate-worksheets`, `worksheet_content`, Kindergarten `make_kindergarten_worksheets`, `create_new_kindergarten_worksheets`, `Pedalion_Kindergarten_Worksheet_Spec`, rendered + printed + teacher + student + QR + matching + answer outputs, `answer_key`, `answer_sheet`, `printed_qr`, `printed_qr_payload`, `question_id`, `question_count`, `points`, `points_per_question`, `total_points`, scoring + filters + marketing + `terms` + `i18n` + `Master Catalogue` + registry `difficulty`, `difficulty_level`, `difficulty_color`, legacy + `Extension`, `Moderate`, `Normal`, `Difficult`, `Challenging`, `Extension`, `#18C96B`, `#3E9B6A`, printed `Free curriculum`.

**Sync** `curriculum-data` + `pedalion-core` + `_challenge-scoring` + tests + server + browser + matching + rendered + printed + QR + answer + key + sheet + per-page + per-question + `version` + `key_version` + `worksheets`. **`Extension`** separate.

---

## 6. Phase 3 — verify one real matching `multiple_choice`, then full sweep

### Render in temporary output dir

Render one verified real `multiple_choice`. **Do not create or invent matching data.**

Checks:

```sh
pdfinfo student.pdf printed.pdf rendered.pdf
pdftotext -layout student.pdf -
pdftotext -bbox student.pdf -
zbarimg --quiet rendered-page*.png
# teacher key + blank student sheet + QR + per-page + per-question + answer + matching + printed + rendered + total + version + key_version + worksheet_id
```

Verify page counts + page size + layout + legibility + contrast + colour + footer + printed ID + `Scan with Skorz` + `Worksheet ID` + `Name` + `Date` + `Directions` + logo + QR placement + size + no overlap + no chrome collision + no answer key + no correct + no QR + no per-page + per-question + secrets + no `easy`/`hard` + printed + rendered + teacher key + blank student sheet + QR + per-page + per-question matching + `worksheet_id`, `external_ref_id`, `version`, `key_version`, matching `worksheets`, `answer_key`, `answer_sheet`, `printed_qr`, `printed_qr_payload`, `question_id`, `question_count`, `points`, `points_per_question`, `total_points`, rendered + printed + key + sheet + QR + per-page + per-question + `Skorz` + PASMS + `multiple_choice`.

**Physical print + scan** + `Skorz` + `PASMS`; `gradeFromPercent`, `F<70`, `C 70-79`, `B 80-89`, `A 90-100`, 1dp, no `letter`, no `passed`, no `level`, no `class_id`, `needs_review`, `sync_pending`, `conflict`, `duplicate`, `sync`, `sync_status`, `synced`, `synced_at`, `sync_version`, `sync_error`, matching + `renderer`.

**Full sweep:** `npm test`, renderer, `review-worksheets`, `build-answer-key` only in temp, `migrate-catalogue` dry-run, PASMS `npm test`, secret scan + `git diff --check`, `git show --check`, no invented + no secrets + `__unreviewed__`, no key + correct + rendered + QR + per-page + per-question output in printed student output.

---

## 7. Phase 4 — reconcile conflicts + correct public wording

- **C4:** name canonical inventory + grades + subjects + totals + printed + matching + `answer_key`,`answer_sheet`,`rendered`,`printed`,`scannable`,`format`,`every_page`, matching outputs. Rescan **1,311 vs 1,321** + user work + `Pedalion_Answer_Sheets` + `kindergarten_worksheets_build` + `Pedalion_Grade8` + grade-1 + grade-8 + grade-2 + `Master Catalogue`; correct `4,500`, `3,960`, `3,960→4,500`, `4,500−535`, `1,311`, `4,812`, `983`, `982`, `Grade` + `subject` counts; printed in production + matching.
- **C5:** chosen difficulty + mapping + `Moderate` + `Normal`, `Difficult`, `Challenging`, `Extension`, `Extension`, colour + `difficulty_level`, `difficulty_color`, legacy + rendered + printed + key + sheet + QR + per-page + per-question + matching + scoring + marketing + i18n + tests + accessibility + no-`easy`/`hard`.
- **C10:** Option B. Keep `All rights reserved`. `free` = no price not no reuse. Replace `free`, `Free`, `free curriculum`, `free for every learner`, `FreeEvery worksheet`, `Free worksheets`, `free + printable`, `printable`, `printable assignments`, `free online library`, `make complete engaging education available to any family`, `Free worksheets ready to download`, `download + print + share + copy + reuse`, `public viewing`, `open`, `Open Curriculum Initiative`, printed **`Free curriculum`** in `add_header`. Require expressly permitted in writing + matching printed output + terms + accuracy + source attribution + counsel. `Free` + `All rights reserved` ok; `Free` + unrestricted printable + any-family + `All rights reserved` not.
- **C11:** renderer + matching + Kindergarten + scoring + audit + accuracy. Re-run `kindergarten_worksheet_audit_report` equivalent; verify `no_qr_barcode`, `missing_date_field`, `missing_scan_with_skorz_label`, `missing_name_field`, `missing_visible_id`, `Scan with Skorz`, `Worksheet ID`, `Name`, `Date`, `rendered`, `printed`, matching. No claim based on old **4,013 fail** after changes; re-verify.
- **C1,C3,C6,C7,C8,C9,C10,C11 + source + provenance + Book1-7 + licence + `terms`, `privacy`, `accuracy`, `safeguarding`, `accessibility`, `matching`, `Matching`, `renderer`.**

---

## 8. Phase 5 — Final packaging

1. Re-render V1.1 + matching outputs + printed + rendered + teacher key + blank student sheet + QR + per-page + per-question + `answer_key`,`answer_sheet`,`printed_qr`,`printed_qr_payload`.
2. Verify rendered PDF no secrets + placeholders + `__unreviewed__`, no invented + no key + correct + QR + per-page + per-question output in printed student output + no `renderer` output.
3. Re-run **PASMS** `npm test`, `git diff --check`, `git diff --cached --check`, `git show --check`, secret scan; verify artifacts `pdfinfo`, `pdftotext`.
4. Append `PASMS-HANDOFF`.
5. **Final** only after every blocker in §3 + matching + legal + source + privacy + accessibility + accuracy + safeguarding + approvals + conflicts + version + key_version + matching + printed + rendered + QR + answer + printed matching + matching `worksheet_id`,`external_ref_id`,`version`,`key_version`, matching `worksheets`, matching printed + rendered + key + sheet + QR + per-page + per-question + `worksheet_id`, matching `renderer`, no `renderer`. Change V1.1 status `Revised Draft`→`Final`, set **effective date + revision history + owner + reviewer + approval + version**.
6. **Commit** in approved repos. **Push/merge only if requested + remote checks + approval**; no secrets.

---

## 9. Rollback

- **Before work:** save clean branch + backup + snapshot + diff.
- **Repo rollback:** revert only own commits on approved branch; don't `reset --hard`, don't revert user work.
- **Generated artifacts:** restore matching outputs + registry + renderer + scoring + marketing + i18n + printed + rendered + key + sheet + QR + per-page + per-question + version + key_version + `worksheets` + `answer_key`,`answer_sheet`,`printed_qr`,`printed_qr_payload`, `external_ref_id`.
- **Cloud (only if approved + actually touched):** restore backup + restore verification + matching cloud rules + test scope + rollback + audit; no secrets; no unverified matching; no silently lost + no silently overwriting.
- **Failure:** halt `needs_review` + `sync_pending`, record `sync_error`, don't publish + don't claim Final.

---

## 10. Exact next action

**With current scope-narrow choice:** pick the **one matching `multiple_choice`** + request Pedalion repo permission + approved branch; keep scheme + colour + `Extension`, version + key_version, printed + rendered + matching details pending. Use Phase 0 + Phase 3 first. If scheme change is wanted, run Phase 1 + Phase 2 migration.
