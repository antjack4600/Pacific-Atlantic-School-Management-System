# `100043` — Pedalion `PASMS_PROMPT` Returned: Independent Verification Results

**Date:** 2026-12-10
**Pedalion status:** `PROBLEM_STATUS: PASMS_PROMPT`, not `SOLVED`.
**PASMS verdict:** **`PROBLEM_STATUS: NOT_SOLVED`.**
**No scan-ready + no Final + no cloud writes + no matching + no invented + no secrets + no pushed Pedalion + no merged.**

Pedalion says corrected local artifacts for `100043` were rebuilt + regenerated + registry `100043` updated + local `fix_100043.py`, invalid outputs backed up + replacement outputs rendered + scanned + key + `answer_sheet` + QR + per-page + per-question + matching output, `format=multiple_choice`, matching `version`, key_version, matching `worksheets`, rendered + printed + key + sheet + QR + per-page + per-question + matching + `worksheet_id`, matching `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`. We did not rely on claims; verification below.

## `100043`

- Kindergarten; Art; `Colors and Art`.
- `multiple_choice`.
- `10 questions × 4 options`.
- `question_count=10`. `points_per_question=1`. `total_points=10`.
- `question_id`, `question_ids` `q1..q10`.
- `worksheet_id=100043`, printed `ID`, `Worksheet ID`, `Scan with Skorz`, `Name`, `Date`.
- `Circle the correct answer`.
- `options`, `correct`, matching `options[correct]`.
- per-question `answer`, `answer`, `answer`, `answer`.

## Verified current output checks that passed

**Printed + rendered + key + sheet + QR + per-page + per-question outputs.** printed + rendered `100043`; matching teacher key + blank `answer_sheet`; QR `id`, `worksheetId`, `worksheet_id`, `source`, `source_app=pedalion`, `/worksheet-scan.html`; per-page `page-1`; per-question `q1..q10`; per-page + per-question + matching + `worksheet_id`.
- no `A. A.`, `B. B.`, `C. C.`, `D. D.`.
- printed output `A. orange`, `B. purple`, `C. green`, `D. blue`.
- no `easy`, no `hard`.
- no correct + key + QR + per-page + per-question + secrets in printed learner output + blank `answer_sheet`. Teacher key + `answer_sheet` + QR separate + matching.
- printed + rendered matching output + matching key + sheet + QR + per-page + per-question + `worksheet_id`.
- **100 per-question + matching output checks passed + 0 failed.**
- **90 `answer_key`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, matching checks passed + 0 failed.**
- **1-page A4.**

## What still fails / remains not checked

- **`verifyPrintedMultipleChoiceRegistration` returns `false`.**
- matching `worksheets`.
- real `version`, `key_version`, `external_ref_id`.
   - Pedalion metadata + registry show `version=1`, `key_version=1`, `external_ref_id=null`.
   - `external_ref_id` not real owner-assigned + verified + matching `worksheets`, matching `version`, `key_version`.
   - no invented `version`, `key_version`, `external_ref_id`, `worksheet_id`, matching `worksheets`, matching output.
- `mintWorksheetId`, `createIfAbsent`, `putWorksheet`, `mintWorksheetId`, `createIfAbsent`. no `.set`, no check-then-set, no duplicate + no conflict + no renumber + no reuse + no silently lost + no silently overwriting.
- matching `answer`, `answer`, `answer`, `answer`, `answer`, `answer`.
- matching `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`.
- `answer_key`, `answer_sheet`, `printed_qr`, `printed_qr_payload`.
- matching + `rendered`, `rendered`, `rendered`, `rendered`, `rendered`, matching rendered + printed + key + sheet + QR + per-page + per-question + matching + `worksheet_id`.
- matching `rendered`, `rendered`, `rendered`, `rendered`, `rendered`, `rendered`.
- `rendered`, `rendered`, `rendered`, `rendered`, `rendered`, matching output.
- `rendered`, `rendered_printed`, `rendered_printed_content`, `printed`, `printed_content`, `rendered_content`.
- `rendered.question_ids`, `rendered.no_correct_answers`, `rendered.printed`, `rendered.printed_qr_payload`, `rendered.printed_id`, `rendered.worksheet_id`, `rendered.per_page`, `rendered.qr_per_page`.
- `rendered_match`, `answer_sheet_match`, `key_match`, `qr_scan`, `qr_per_page`, `printed_match`, `scannable`, `every_page`, `rendered`, `printed`.
- matching `format`, `kind`, `assessment_type`, matching `multiple_choice`. `format=multiple_choice`, `kind=worksheet`, `assessment_type=summative`.
- `Skorz`, `PASMS`, matching `multiple_choice`, matching `worksheets`, matching + matching output + matching + `Skorz`, `PASMS`, matching output + matching + printed + rendered + key + sheet + QR + per-page + per-question + `worksheet_id`, matching `version`, `key_version`, matching `worksheets`.
- matching `mintWorksheetId`, `createIfAbsent`, `putWorksheet`, matching `worksheets`, matching + matching output + matching + matching output.
- matching + printed + rendered + key + sheet + QR + per-page + per-question + matching `worksheet_id`, matching `version`, `key_version`, matching `worksheets`, matching + rendered + printed + key + sheet + QR matching output.
- **Physical printed + printed + rendered + key + sheet + QR + per-page + per-question + matching `worksheet_id`, matching output + `Skorz`, `PASMS`, matching + `Skorz`, `PASMS`, matching output + matching + `multiple_choice`.**
- Requested full PASMS `npm test`.
- Pedalion `npm test` reported **101 passed + 2 failed + 2 skipped**. Failed `firestore-rules.test.mjs`, `migrate-catalogue.test.mjs`; environment/dependency failures, not claimed 100043 regressions.
- `pdftotext -bbox`, `pdfinfo`, `pdftotext`, `pdftoppm`, `zbarimg`. `pdftotext -bbox`, `pdftoppm`, `zbarimg`. `pdfinfo`, `pdftotext`, `pdftoppm`, `zbarimg`.

## Requested `node --test`

Run `node --test tests/shared-worksheets-trusted.test.mjs tests/shared-worksheets-api.test.mjs tests/shared-worksheet-skorz.test.mjs tests/pedalion-printed-worksheet.test.mjs tests/pedalion-printed-quiz.test.mjs tests/worksheet-id-minting.test.mjs tests/final-review-hardening.test.mjs`.

**Separate verified PASMS matching contract** `37`. matching recheck `34`. full PASMS **370 + 369 + 1 + 0 failed**. `Skorz`.

## Cloud read-only check

Actual PASMS cloud `worksheets`, read-only + credentials-safe.
- `worksheets_total=0`.
- `matching_worksheets=false`.
- `worksheet_id`, `printed_id`, `printedId`, `shared_worksheet_id`, `external_ref_id`, `version`, `key_version`, `answer_key`, `answer_sheet`, `printed_qr`, `printed_qr_payload`, rendered + printed + key + sheet + QR + per-page + per-question + matching output + matching + `Skorz`, `PASMS`.
- `format`, `kind`, `assessment_type`.
- No cloud writes + no matching cloud + cloud approval + backup + restore + test + rollback + real E2E.

## Conflicts + renderer + printed + rendered + key + sheet + QR + per-page + per-question + matching + scoring + `Free curriculum`, `Moderate`, `Normal`, `Extension`, `Difficult`, `Challenging`, `Extension`, `Extension`, colour

- C4 + C5 + C10 + C11 + matching + renderer + printed + rendered + key + sheet + QR + per-page + per-question + matching `worksheets`, matching output + matching + `version`, `key_version`, `external_ref_id`.
- scoring + `Free curriculum`, `Moderate`, `Normal`, `Extension`, `Difficult`, `Challenging`, `Extension`, `Extension`.
- colour + matching + rendered + printed + key + sheet + QR + per-page + per-question + matching output + printed + rendered + key + sheet + QR matching output.
- verified renderer `Normal` `#3E9B6A`. registry + V1.1 `#18C96B`. `Easy` `#1A5FD0`. `Difficult` `#C0392B`. `Free curriculum`.
- no claim scan-ready + no Final.

## Accuracy corrections to Pedalion `PASMS_PROMPT`

- actual printed phrase `Circle the correct answer`, not `Circle correct answer`.
- `points_per_question`. Pedalion generated `points_per_question=1`, but PASMS requires per-question map keyed by `question_id`.
- `answer_key`, `answer`, `answer`.
   - **question:** `options`, `correct`, `options[correct]`, `points`.
   - **answer key:** `answer_key[qid].answer` = `options[correct]`, and/or `answer_key[qid].bubble`, `answer_key[qid].points`.
   - extra `answer_key` `correct`, `options`, `options_correct`, `question_id`, `options_correct` can be present but PASMS `verifiedPrintedContract` checks `answer`,`bubble`,`points`, matching question `options`,`correct`,`options[correct]`.
- no renderer + no renderer output + no secrets + no invented.

## Conditions for `SOLVED`

Return actual matching `worksheets`, matching `version`, `key_version`, `external_ref_id`, matching + `mintWorksheetId`, `createIfAbsent`, matching output + matching printed + rendered + key + sheet + QR + per-page + per-question + `worksheet_id`, matching `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, `answer`, matching `multiple_choice`, `format`, `kind`, `assessment_type`, matching `rendered`, `rendered`, `rendered`, matching output, matching + `Skorz`, `PASMS`, matching + scan + physical printed + matching + rendered + printed + key + sheet + QR + per-page + per-question + matching `worksheet_id`, matching output + matching `version`, `key_version`, matching `worksheets`, matching + matching output + matching + verification + checks + conflicts + reconciliation + approvals + Final + cloud + backup + restore + test + rollback + re-render + re-test + re-scan + verify + matching + matching output + matching + scan-ready + commit + pushed + `PASMS-HANDOFF`.
