# Analytics Class Glasses Visual Parity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scope exact Class Glasses analytics component + responsive + token styling to `.analytics-panel` without backend changes.

**Architecture:** Add one scoped CSS block + source regression tests; rendered verification reuses existing PASMS + Class Glasses pages. Keep existing rendered + backend + safe output untouched.

**Tech Stack:** Vanilla CSS + Electron + existing renderer + Node test + Playwright + OCR + Electron packaged smoke.

**Spec:** `docs/superpowers/specs/2026-12-08-analytics-class-glasses-parity-design.md`

## Global Constraints

No backend/data contracts + no new dependency + no other tabs + no `renderer`, secrets + prototype + `__unreviewed__`, key + sheet + QR + rendered + printed + per-page + per-question + `worksheet_id`, `question_id`, `question_ids`, `question_count`, `external_ref_id`, `class_id`, `student_id`, `teacher_id`, `school_id`, `pasms_user_id`, `renderer`, `letter`, `passed`, `level`, `class_id`, no `gradeFromPercent`, no invented + no duplicate + no overwriting + no `sync`, `sync_pending`, `synced`, `synced_at`, `sync_version`, `sync_error`, `sync_status`, `conflict`, `duplicate`, `needs_review`, `version`, `key_version`, `renderer`. No pushed + no merge + no cloud.
No `answer`, `answer_key`, `answer_sheet`, `answerSheet`, `answerKey`, `answerKeyBubbles`, `answer_keys`, `answer_sheets`, `answerSheetBubbles`, `answer_sheet_key`, `printed_key`, `printed_correct`, `correct`, `points`, `points_per_question`, `pointsPossible`, `pointsScored`, `points_possible`, `points_scored`, `score`, `score_percent`, `percent`, `totalPoints`, `total_points`, `question_count`, `rendered`, `rendered_printed`, `rendered_printed_content`, `printed`, `scannable`, `format`, `printed_qr`, `printed_qr_payload`, `printed_id`, `printedId`, `shared_worksheet_id`, `sharedWorksheetId`, `original_slug`, `source`, `source_app`, `source_id`, `kind`, `assessment_type`, `renderer` keys + output.

## Review Focus

1. Other PASMS tabs + `.card`, `.card-label`, `.card-value`, `.dashboard-layout`, `.side-rank-card`, `.rank-box`, `.assessment-row`, `.student-hero`, `.pill`, `.chart-card`, responsive + forced colors + reduced motion + contrast + keyboard + focus + `renderer`, secrets + key + QR + rendered + printed + per-page + per-question + `worksheet_id`, `external_ref_id`, `key_version`, `version`, `source`, `sync`, `feedback`, `messages`, `sync_outbox`, `audit`, `migration`, `logs`, `screenshots`, `synced_at`, `sync_version`, `sync_error`, `sync_status`, `sync_pending`, `synced`, `duplicate`, `conflict`, `needs_review`, `class_id`, `letter`, `passed`, `level`, `renderer`, secrets + `__unreviewed__`, no invented + no `renderer`.

---

### Task 1: Scoped Class Glasses parity

**Files:** Modify `app/electron/style.css`; Create `tests/analytics-class-glasses-parity.test.mjs`
**Interfaces:** Consumes existing PASMS `.analytics-panel`; produces scoped `.analytics-panel` Class Glasses selectors + `var(--brand-dark)`, `var(--brand-soft)`, `var(--chart-student)`, `var(--chart-class)`, `var(--chart-grade)`, `var(--chart-grid)`.

- [ ] **Step 1: Write failing test** `tests/analytics-class-glasses-parity.test.mjs` checking required selectors + values.
- [ ] **Step 2: Run test** `node --test tests/analytics-class-glasses-parity.test.mjs` expected FAIL missing scoped rules.
- [ ] **Step 3: Append scoped CSS** exact Class Glasses values + responsive `max-width:1200px` + `max-width:700px` + `@media max-width:40rem` safety + forced-colors + reduced-motion + token aliases.
- [ ] **Step 4: Run test** `node --test tests/analytics-class-glasses-parity.test.mjs` expected PASS.
- [ ] **Step 5: Rendered verify** screenshots mobile/tablet/desktop + computed styles + OCR + no horizontal overflow + console + no unlabeled buttons + keyboard/focus + empty + rendered.
- [ ] **Step 6: Full verify** `npm test`, `npm run dist`, `SMOKE=1`, packaged `SMOKE=1`, `git diff --check`, secret scan.
- [ ] **Step 7: Commit** local only if requested; no pushed + no merge.
