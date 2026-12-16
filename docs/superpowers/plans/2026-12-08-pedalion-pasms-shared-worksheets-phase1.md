# Shared Pedalion / PASMS Worksheets Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) or `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect Pedalion-created assignments + quizzes + worksheets + tests to shared PASMS `worksheets`, verified `answer_key`, `answer_sheet`, printed + scannable `worksheet_id` QR output, per-question + result sync, and PASMS / Skorz / Class Glasses analytics, scalable, secure, idempotent, no overwrite, no duplicate, no invented data.

**Architecture:** Consolidate `skorz-scan-a1` + `pasms-logo-attendance`; extend `sms/worksheet-store.mjs`, not duplicate it. Canonical `worksheet_id` = unique stable **6-digit numeric string**, **PASMS trusted `/worksheets` registry mints + reserves** before printing. `worksheets` stores student-safe `questions`, `question_ids`, `answer_key`, `answer_sheet`, `points_per_question`, `total_points`, `answer_sheet_url`, `printed_pdf_url`, `printed_qr_payload`, `key_version`, shared source + identity + `external_ref_id`, `school_id`, `teacher_id`, `class_id`, `pasms_user_id`, `sync_*`, `schema_version`, `version`. `question_results`, `assessment_results`, `grades`, `messages` are separate. **Local `createLocalFirestore` + `sync_pending`; shared production Firestore `pacific-atlantic-sms` `(default)`, not `pedalion-edtech`; trusted server API; no renderer key access.** Firestore + event `sync_outbox`, `audit`, transactions + `createIfAbsent`, retry + backoff + replay + no overwrites + no duplicates + pagination + per-school + per-teacher + per-worksheet indexes. PASMS `gradeFromPercent`; no caller `letter/passed/level`; no `class_id` on `/grades`.

**Tech Stack:** Node.js ESM PASMS; Electron; Firestore Native Firebase Admin v14 trusted server; local Firestore; Pedalion web/standalone; printed renderer + scannable QR `worksheet_id`; Skorz confirmed printed scan; Class Glasses; Node `node:test`; Firestore emulator + rules tests; Electron `npm run dist` + packaged `SMOKE=1`. No new payment; no secrets; no other project changes.

**Spec:** `docs/superpowers/specs/2026-12-07-pedalion-pasms-shared-worksheets-design.md`
**Related existing spec:** `docs/superpowers/specs/2026-12-05-skorz-scan-tab-pedalion-worksheet-db-design.md` (`skorz-scan-a1`; approved 6-digit PASMS-minted `worksheet_id`, `sms:importWorksheets`, `/worksheets.answer_key`, `/question_results`, `sms:submitGrade`, local phase; printed QR then marked future; verified current no-overwrite only `putWorksheet`, not `recordQuestionResults`.)

## Global Constraints

- **Shared project** `pacific-atlantic-sms`; Firestore Native `(default)`; approved. Separate from `pedalion-edtech`. Region, current live rules, credentials, backups, Firebase Auth, app registration, school scope, cloud quota, trusted server + emulator + staging **not verified**. No secrets printed/read/committed; no real cloud writes yet.
- **Integration target:** `skorz-scan-a1`, incorporating `pasms-logo-attendance`, not `main`. No `external_grade_records`, `external_student_notes`, contradictory `worksheet_keys`, contradictory rename. No merge/push without explicit approval. Preserve original checkout uncommitted; no `git reset`, `git checkout`, `git stash`, `git clean`, destructive; original checkout only read. Work in isolated worktree.
- **Canonical shared `worksheet_id`.** Unique numeric **6-digit string** `100001`, `100042`, `100110`, `...`. PASMS trusted `/worksheets` registry allocates + reserves + transactionally mints + checks collision + checks `source_app + source_id`, `source_app + external_ref_id`, `worksheet_id`. **No reuse + no renumber + no regenerate + no silent overwrite + no silent merge + no duplicate**; same `worksheet_id` return `duplicate` if exact + `conflict` if changed; same `source_app + external_ref_id` per `source_app`, same `source_app + source_id`, duplicate result `external_ref_id`, `question_id`, scan id `external_ref_id` handling explicit. Retry `skippedDuplicates`, `duplicate`, `written`, `synced`, `sync_pending`, `conflict`, `status`. Legacy recommended 110 `100001-100110` **only** if full verified source + key + question + points + printed mapping + no collision + backup + verified counts; currently verified 70 + 77, **not** 110.
- **ID aliases additive migration:** preserve `id`, `assignment_id`, `worksheetId`, `printed_id`, `printedId`, `shared_worksheet_id`, `sharedWorksheetId`, `external_ref_id`, `printed_id`, original slug, `worksheet_id`. `id→worksheet_id`, `assignment_id→worksheet_id`, `worksheetId→worksheet_id`, `printed_id→worksheet_id`, `printedId→worksheet_id`, `shared_worksheet_id→worksheet_id`, `sharedWorksheetId→worksheet_id` only verified; `external_ref_id` separate `source_app + external_ref_id`, not substitute. No renaming/deletion.
- **Required printed + scan-able output for every assignment + quiz + worksheet + test** created in Pedalion: printed `worksheet_id`, scannable QR `worksheet_id`, matching printed + rendered student-safe content + printed `answer_sheet`, private `answer_key`, per-question + `question_id`, `points_per_question`, `total_points`, `key_version`, `printed_pdf_url`, `answer_sheet_url`, `printed_qr_payload`, no correct answers in student printout, no answer key/secrets/student data/private links/payment in QR, printed `answer_key` teacher-admin only, no key in printed student output/logs/chat/commits/screenshots/messages. QR minimum plain numeric `worksheet_id`; recommended verified JSON `{worksheet_id,source_app}`; migration accept legacy `worksheetId`, `assignmentId`, `id`, `printed_id`, `printedId`, `shared_worksheet_id`, `sharedWorksheetId`. QR per printed page + `worksheet_id`; QR per page preferred; min QR per printed assignment + printed id; multipage all pages. Manual `worksheet_id`. Printed after `worksheet_id`, key + answer sheet + rendered + QR + `worksheets` reservation ready. No printed final id + QR before reservation; no temp printed slug claiming shared.
- **Answer key + answer sheet verification.** Map printed + scan-able multiple choice numeric `correct`, `options`, `points`, `question_count`, rendered printed + printed answer sheet + private key. Numeric `correct` `0 <= correct < options.length`; `answer_key.qN.answer|bubble = options[correct]`; only verified `options[correct]`; preserve `correct`; verify key type; verify `answer_sheet` match. `answer_key`, `answerKey`, `answerKeyBubbles`, `answerSheet`, `answer_keys`, `answer_sheets`, `answer_sheet`, `answer_key`, `answer_sheet`, `answer_key`, `points`, `points_per_question`, `pointsPerQuestion`, `total_points`, `totalPoints`, `points`, `question_count`, `question_id`, `questionIds`, `question_ids`. Assignment-level `points` **not** assumed per-question; `total_points` not invented; `points_per_question` verified from rendered output + key + source + `total_points` sum + `question_count`. No answer key printed. `answer_sheet` printed blank separate from answer key. `answer_keys` source `answer_sheet` string + `answer_keys.assignment_id→id`; derive only when verified + verified rendered + verified `options[correct]` + verified point distribution; otherwise `sync_pending` + `needs_review`, **not** blank/invented key + not `points=20`. **Unsupported types** `short_answer`, `matching`, `ordering`, `fill_in_blank`, non-bubble + short + matching + ordering + fill-in + project + partial + other + online-only output `needs_review` + `sync_pending`; preserve rendered + key + points; no pretend auto-grade. Online assignments + quizzes + printed + online + hybrid + test + exam + benchmark + worksheet all canonical; online `quizzes`, `progress`, `messages`, `classes`, `students`, `teachers`, `subjects`, `organizations`, `schools`, `assessment_results`, `question_results`, `grades`, `messages`. Printed online-only quizzes printed QR + answer sheet when scan-able.
- **Required printed source fields** `id`, `assignment_id`, `worksheetId`, `printed_id`, `printedId`, `name`, `title`, `subject`, `subject_id`, `grade`, `grade_level`, `gradeLevel`, `grade`, `topic`, `type`, `kind`, `assessment_type`, `question_count`, `questions`, `options`, `correct`, `answer_sheet`, `answer_key`, `answerKey`, `answerKeyBubbles`, `answer_sheet`, `points`, `points_per_question`, `total_points`, `totalPoints`, `question_id`, `questionIds`, `question_ids`, `source`, `source_app`, `created_at`, `createdAt`, `created_by`, `teacher_id`, `school_id`, `class_id`, `pasms_user_id`, `term`. **Quiz-specific** `quiz`, `quizzes`, `test`, `exam`, `benchmark`, `assignment`, `worksheet`, `difficulty`, `pass_percent`, `points_possible`, `points_scored`, `score_percent`, `percent`.
- **Result contract.** `source_app="pedalion"` + `source_app="skorz"` + `source_app="class-glasses"`; `worksheet_id`, `printed_id`, `external_ref_id`, `pasms_user_id`, `student_id`, `school_id`, `teacher_id`, `class_id`, `assessment_name`, `assignment_name`, `name`, `assessment_type`, `subject`, `subject_id`, `term`, `grade`, `grade_level`, `gradeLevel`, `points_scored`, `pointsScored`, `points_possible`, `pointsPossible`, `percent`, `score_percent`, `date_taken`, `scanned_at`, `graded_at`, `graded_by`, `incorrect_items`, `feedback_note`, `corrections`, `question_results`, `sync_pending`, `sync_status`, `synced_at`, `sync_error`. `question_results` per `worksheet_id`, `student_id`, `question_id`, `correct`, `points_awarded`, `points_possible`, `response`, `subject_id`, `term`, `graded_by`, `graded_at`, `source_app`, `external_ref_id`, `class_id`, `teacher_id`, `missed_count`, `total_count`, `miss_rate`, `worstQuestion`.
- `points_scored >= 0`; `points_possible > 0`; `points_scored <= points_possible`; finite numeric no numeric-string; `score_percent=100*points_scored/points_possible`; `percent=score_percent`; recompute; no invented; no caller `letter`, `passed`, `level`, `grade`, `grading_scale`, `roundedPercent`, `passed`, `level`, `letter`; no partial credit unless verified; no caller `class_id`, `teacher_id`, `school_id`, `pasms_user_id`, `student_id` trusted; `class_id` roster + analytics + `classes.student_ids` + `class_id`; no `class_id` on persisted `/grades`. `gradeFromPercent` `F<70`, `C 70-79`, `B 80-89`, `A 90-100`, 1dp, `passed>=70`, `letter=level`; no `score` overrides.
- **Scan confirmation.** `source_app="skorz"`; `confirmed=true`; `__unreviewed__` blocks; teacher review; no auto-confirm; key from `/worksheets` `worksheet_id`, `answer_key`, `question_ids`, `points_per_question`, `total_points`, `answer_sheet`; no retype key; no printed student key; no secret key in QR. **Pedalion results** `source_app="pedalion"` only when verified + no duplicate; separate Skorz scans shared `worksheet_id`. `sms:importPedalionScore` + `sms:importPedalionWorksheet` + `sms:importPedalionQuiz` + `sms:importWorksheets` + `sms:importSkorzScan` + `sms:getAnalytics` + `sms:getQuestionMissStats`.
- **Feedback + analytics.** Student-visible `messages` `Assignment feedback: <assessment_name>`, `to_student_id`, `to_pasms_user_id`, `student_id`, `subject`, `body`, `created_at`, `source_app`, `external_ref_id`, `worksheet_id`; score summary + incorrect + corrections + teacher/scan reference + `feedback_note`; no `feedback` write before `confirmed=true`; no secrets. Class Glasses `classes`, `students`, `records`, `summaries`, `assessmentName`, `pointsScored`, `pointsPossible`, `worksheet_id`, `external_ref_id`, `classId`, `studentId`, `subject`, `term`, percent + per-student + per-class + per-subject + per-teacher + per-term + per-worksheet + per-question + rank + trends + no invented + no student names aggregate + no sample + empty state. **Term 1 + Term 2; Term 3 excluded**; Term3 excluded until started; accumulative report cards separate.
- **Shared identity.** `pasms_user_id`, `role`, `school_id`, `teacher_id`, `student_id`, `class_id`, `email`, `username`, `source_app`, `external_ref_id`; one PASMS account across Pedalion/PASMS/Skorz/Class Glasses; standalone `sync_pending`; no Pedalion component-only invented PASMS identity; Pedalion `student_id` + `class_id` results only if verified. Server verifies Firebase ID token `verifyIdToken`; reads `/users` role + `school_id` + `teacher_id` + `student_id`; server `can`. Teacher own school + worksheets + scans; admin school-wide; student/parent own + permitted child printed + results; answer key teacher/admin + trusted Skorz. `pasms_user_id`, `student_id`, `teacher_id`, `school_id`, `class_id`, `external_ref_id`, `worksheet_id`, `term`, `subject`, `source_app`, `sync_pending`.
- **Safe + no data loss.** reject secrets + password + secret + token + api key + credential + private key + service account + `__proto__` + `prototype` + `constructor`; safe `safeDocId`, `safeCollectionName`; `scrub`; server `created_by`; no HTML injection; no answer key output; no personal data + key + secrets in logs; no overwrite + no silent + no silent merge + no duplicate + no drop + no invented + no data loss + no key retype + no reprint key change + no delete old fields + no secret scan skip. Backup + restore + `checkReferences` + `createIfAbsent` + `rejectSecrets` + `safeDocId`.
- **Readable repo notes** `CHANGE-NOTE`, `PASMS-HANDOFF`, `PEDALION-ATTENTION`, `Skorz`, `Class Glasses`, `PASMS`, `CHANGED`, `CURRENT-GOAL`, `OTHER-APPS`, `VERIFY`, `from_app`, `to_app`, `status`, `what`, `data_contract`, `notes`, `date`, `author`. No secrets.
- **Full verification before claiming done:** `node --test tests/*.test.mjs`, `npm run dist`, `SMOKE=1`, `git diff --check`, secret scan, `git add -A`, commit; no `git push` + no `git merge`. Doc-only slice verification can run `git diff --check`, full test + dist + smoke at final. Failed tests remain failing; no `PASS` claims; real E2E `BLOCKED`, not `PASS`, without real artifacts.

## Review Focus

1. **Real Pedalion `assignments_complete` mismatch + key verification.** Current 70 `english_assignments` + 77 `answer_keys`, not 110; `id`, `grade_level`, `subject`, `title`, `points`, `pass_percent`, `question_count`, `questions`, `description`, `difficulty`; `questions` array `text`, `options`, numeric `correct`; `answer_keys.assignment_id`, `answer_sheet` **string**; `answer_keys.assignment_id→id`; no `worksheet_id`, `external_ref_id`, `question_id`, printed `answer_sheet` + key + QR + point distribution + `assignment_id` + `worksheetId`. Test `options[correct]`, key source `answer_sheet` verification, per-question + rendered + points + total + `question_id`, `points_per_question`, `answer_sheet`, `answer_key`, `answer_keys`, `answerSheet`, `answerKey`, `answerKeyBubbles`, `answer` + `bubble`, unmatched extra answer keys + no invented.
2. **Concurrency + idempotency + no overwrite + no reuse + scaling.** Concurrent `Promise.all` registration; duplicate `worksheet_id`, `source_app + source_id`, `source_app + external_ref_id`, `client_request_id`, `event_id`, result `external_ref_id`, `worksheet_id__student_id__question_id`, `key_version`, `version`, `sync_version`; transaction + `createIfAbsent`; check-then-set race; retry + `sync_pending` + `sync_error` + conflict + no silent merge + no silently lost events + no duplicate + no overwriting + printed `key_version`. Pagination + school + teacher + worksheet + term + source + `sync_pending`.
3. **Answer-key + answer-sheet + printed + scan + security leaks.** Firestore field reads can't hide key in public `worksheets`; `worksheets` + key read teacher/admin + trusted Skorz only; renderer + student + parent + public + QR + printed student output + printed key + `sms:getWorksheets` key removed/split; no correct answer in QR + rendered student + `printed_qr_payload` + logs + commits + chat + screenshots + `sync_error` + `messages`; no secrets.
4. **Printed QR + rendering + unsupported question types + printed `key_version`.** Legacy Pedalion QR `{worksheetId,openMath}` + slug; current `worksheet_id` not numeric; QR `worksheetId`, not `worksheet_id`. Change QR payload minimum `worksheet_id` + printed + human id + `worksheet_id` + QR per page + QR scan + manual + no answers + key + rendered + printed answer sheet + matching printed key + `key_version`. `multiple_choice` only proven; `short_answer`, `matching`, `ordering`, `fill_in_blank`, other `needs_review`.
5. **Cloud `pacific-atlantic-sms` + Firestore rules + identity + school scope + sync + offline + migration.** Region + live rules + Firebase Auth + service + trusted + `asia-southeast3` claims + backups + quotas + Spark + Blaze + emulator + staging. No cloud + no real-auth claim. Pedalion-only `sync_pending`. `sync_outbox`, `synced_at`, `sync_status`, `sync_error`, `sync_pending`, `sync_version`, `synced`, retries + dead letter. Additive backfill + preserve + backup + dual-read + dual-write + conflict + shadow + migration + no overwriting.
6. **Feature branches + Pedalion authoritative app + printed + quizzes + scope.** Current `main` missing `/worksheets` + `/question_results` + adapters + `sms:getAnalytics` case; `pasms-logo-attendance` + `skorz-scan-a1`; actual `PedalionApp` placeholder; actual repo-linked Pedalion; which launched; printed `worksheets` + generated `www` + `dist` + `android`; all printed + online + assignments + quizzes + tests + worksheets; original checkout + original uncommitted + Pedalion no edits.
7. **Skorz + Class Glasses + PASMS result + grade correctness + no-duplicate + feedback.** `sms:importSkorzScan`, `sms:importPedalionScore`, `sms:importClassGlasses`, `sms:getAnalytics`, `gradeFromPercent`, `__unreviewed__`, `confirmed`, `sync_pending`, `synced`, `needs_review`, `incorrect_items`, `feedback_note`, `corrections`, `question_results`, `gradeFromPercent`, no `class_id`, score percent + points + partial + no invented.
8. **Cross-app real E2E.** Actual printed Pedalion assignment + printed quiz + online assignment + online quiz + test + matching printed QR + matching printed `worksheet_id` + matching printed answer sheet + matching `answer_key` + `answer_sheet` + per-question + points + `worksheets` + Skorz `/worksheets` + confirmed scan + `question_results` + `assessment_results` + `grades` + `messages` + Class Glasses `.classglasses.json` + Pedalion `assessment_results` + `question_results` + `worksheet_id` + `external_ref_id`, one `SHARED_WORKSHEET_ID`, no `sync_pending`, no secrets, no duplicate + rerun + no overwriting + real printed render + QR scan + key match + per-question + feedback + gradebook + analytics + no invented + no `BLOCKED`→`PASS`.

---
### Task 1: Consolidated checkout + contract tests + pure canonical mapping + QR + source-shape verification

**Files:**
- Create: `sms/shared-worksheets.mjs`
- Create: `tests/shared-worksheets.test.mjs`
- Modify: `sms/worksheet-store.mjs`
- Modify: `app/analytics-extended.mjs`
- Modify: `docs/cross-app-e2e.md`
- Modify: `docs/pasms-handoff-notes.md`

**Interfaces:**
- Consumes: actual Pedalion `assignments`, `quizzes`, `assignments_complete.english_assignments`, `assignments_complete.answer_keys`, `answer_sheet`, `answer_keys`, `questions`, `options`, `correct`, `points`, `question_count`, `id`, `assignment_id`, `worksheetId`, `printed_id`, `printedId`, `worksheet_id`, `name`, `title`, `grade`, `grade_level`, `gradeLevel`, `subject`, `subject_id`, `topic`, `type`, `kind`, `term`, `source`, `created_at`, `created_by`, `teacher_id`, `school_id`, `class_id`, `pasms_user_id`, `external_ref_id`.
- Produces: `normalizeSharedWorksheet(input, opts) -> SharedWorksheetDraft`, `normalizePedalionAssignment(input, opts)`, `normalizePedalionQuiz(input, opts)`, `verifyPrintedMultipleChoice(question, key, points, rendered)`, `mintPrintedQrPayload(worksheet_id) -> string`, `canonicalQrPayload(worksheet_id)`, `rejectSharedWorksheetSecrets(input)`, `stableSourceRefId(source_app, kind, source_id)`, `worksheetDocId(worksheet_id)`, `WorksheetRegisterInput`, `WorksheetRegisterResult`. `worksheet_id` numeric **not** minted here.
- Canonical `SharedWorksheetDraft` fields: `worksheet_id`, `source`, `source_app="pedalion"`, `source_type`, `kind`, `assessment_type`, `source_id`, `external_ref_id`, `printed_id`, `shared_worksheet_id`, `worksheetId`, `printedId`, `original_slug`, `title`, `name`, `assessment_name`, `subject`, `subject_id`, `grade`, `grade_level`, `gradeLevel`, `topic`, `term`, `question_count`, `question_ids`, `questions`, `answer_key`, `answer_sheet`, `points_per_question`, `total_points`, `answer_sheet_url`, `printed_pdf_url`, `printed_qr_payload`, `key_version`, `version`, `schema_version`, `sync_pending`, `sync_status`, `synced_at`, `sync_error`, `created_at`, `created_by`, `teacher_id`, `school_id`, `class_id`, `pasms_user_id`.

- [ ] **Step 1: Verify clean isolated worktree + current failing tests + repo conventions + `CHANGE-NOTE` + `PASMS-HANDOFF` + `PEDALION-ATTENTION`.** Run `git status --short`, `node --test tests/worksheet-store.test.mjs`, inspect `sms/worksheet-store.mjs`, `app/analytics-extended.mjs`, `sms/grading.mjs`, `sms/sms-store.mjs`, `sms/sms-types.mjs`, `app/roles.mjs`, `app/referential-integrity.mjs`, `app/firebase-trusted.mjs`, actual Pedalion field **names/types only** + `docs/cross-app-e2e.md`.
- [ ] **Step 2: Write failing contract tests.** Assert numeric `/^\d{6}$/`, stable `worksheet_id`, legacy aliases, no overwrite, `source_app`, `kind`, `assessment_type`, printed + scan + online + quiz + assignment + test + worksheet + exam, `question_ids`, `answer_key`, `answer_sheet`, `points_per_question`, `total_points`, no invented, verified `question_id`, numeric `correct`, `options`, `options[correct]`, key `answer|bubble`, key `points`, per-question points + total + rendered match, no key in QR + no key in printed student output + no secrets + no `__proto__`, `worksheet_id` QR minimum + `source_app`. Test `short_answer`, `matching`, `ordering`, `fill_in_blank`, unmatched key + invalid `correct` + unknown `question_type`, invalid + numeric-string `points`, total mismatch + `points=...` not `points=1`, `points=20`, invented + printed without reservation + key/sheet/QR + printed `worksheet_id`.
- [ ] **Step 3: Run test to verify it fails.** Run `node --test tests/shared-worksheets.test.mjs`. Expected `ERR_MODULE_NOT_FOUND` + assertion failures.
- [ ] **Step 4: Implement pure canonical mapping + QR + verification.** Reuse `createWorksheet`, `createAssessmentResult`, `createQuestionResult`, `normalizeSharedIdentity`, `rejectSecrets`, `safeDocId`, `gradeFromPercent`. Do not implement grading. No printing key contents.
- [ ] **Step 5: Run test + existing cross-app tests.** Run `node --test tests/shared-worksheets.test.mjs tests/worksheet-store.test.mjs tests/analytics-all-phases.test.mjs tests/cross-app-e2e.test.mjs`. Expected PASS.
- [ ] **Step 6: Commit.** `git add ... && git commit -m "feat: define shared Pedalion worksheet contracts"`.

### Task 2: Atomic PASMS registry + no overwriting + numeric `worksheet_id` minting + legacy backfill

**Files:**
- Modify: `sms/worksheet-store.mjs`
- Create: `scripts/migrate-pedalion-worksheets.mjs`
- Create: `tests/worksheet-id-minting.test.mjs`
- Create: `tests/pedalion-worksheets-import.test.mjs`
- Create: `tests/worksheet-migration.test.mjs`
- Create: `tests/fixtures/pedalion-register-worksheet.json`
- Create: `tests/fixtures/pedalion-register-quiz.json`
- Create: `tests/fixtures/pedalion-printed-assignment.json`
- Create: `tests/fixtures/pedalion-printed-quiz.json`
- Create: `tests/fixtures/pedalion-online-assignment.json`
- Create: `tests/fixtures/pedalion-online-quiz.json`
- Create: `tests/fixtures/pedalion-assignments-complete.json`
- Create: `tests/fixtures/pedalion-answer-keys.json`

**Interfaces:**
- Consumes: `SharedWorksheetDraft`, `putWorksheet`, `getWorksheet`, `listWorksheets`, `normalizeWorksheet`, `isValidWorksheetId`, `importPedalionWorksheets`, actual Pedalion `assignments`, `answerKeys`, `answer_keys`, `answer_sheet`, `assignment_id`, `id`, `source`, `created_by`, verified `question_id`, `correct`, `options`, `points`, `points_per_question`, `total_points`, `answer_key`, `answer_sheet`, rendered output, `source_id`, `external_ref_id`, `sync_pending`, `sync_status`, `sync_error`, `version`.
- Produces: `mintWorksheetId(db, opts) -> Promise<string>`, `putWorksheet(db, worksheet, opts) -> Promise<{created:boolean,duplicate?:boolean,conflict?:boolean,status?:string,worksheet:...,worksheet_id?:string,error_code?:string}>`, `putWorksheetCreateIfAbsent`, `registerPedalionWorksheet(db, input, actor)`, `registerPedalionQuiz(db, input, actor)`, `registerPedalionWorksheet(db, input, actor) -> WorksheetRegisterResult`, `registerPedalionQuiz(...)`, `WorksheetRegisterResult`.
```js
// WorksheetRegisterResult
{
  status: 'created' | 'duplicate' | 'sync_pending' | 'needs_review' | 'conflict',
  written: 0 | 1,
  duplicate: boolean,
  skippedDuplicates: number,
  worksheet_id: string | null,   // only PASMS-reserved numeric id; printing blocked until set
  printed_id: string | null,
  printed_qr_payload: string | null, // `worksheet_id`, no answers
  external_ref_id: string,
  source_app: 'pedalion',
  version: number,
  key_version: number,
  sync_pending: boolean,
  error_code: 'unauthenticated' | 'permission-denied' | 'invalid-argument' |
              'not-found' | 'already-exists' | 'duplicate' | 'conflict' |
              'sync_pending' | 'needs_review' | 'internal' | null
}
```
- `registerPedalionWorksheet` returns `answer_key` **not** echoed. `getWorksheet` key read separate Task 3.
- `migratePedalionWorksheets(db, {assignments, answerKeys, printedOutputs, rendered, backupPath, school_id, teacher_id, created_by, source, source_app, preserveFields, sync_pending})`.

- [ ] **Step 1: Write failing tests.** Existing printed + scan + online `assignments`, `quizzes`, `tests`, `worksheets`, `exams`, `benchmarks`, `projects`, `other`, `printed`, `online`, `hybrid`. Same `worksheet_id` return duplicate if identical; conflict if changed; no overwrite; same `source_app + source_id`, `source_app + external_ref_id`, `external_ref_id`, `worksheet_id`; no reuse; no silently skipped malformed; concurrent `Promise.all` `Promise.allSettled`; `client_request_id`.
- [ ] **Step 2: Run test to verify it fails.** Run `node --test tests/worksheet-id-minting.test.mjs tests/pedalion-worksheets-import.test.mjs tests/worksheet-migration.test.mjs`. Expected failure `mintWorksheetId is not a function`, `registerPedalionWorksheet is not a function`, current key/sheet + id + QR + conversion + no-overwrite mismatch.
- [ ] **Step 3: Implement atomic registry.** Replace check-then-set `putWorksheet` with Firestore-compatible `runTransaction` + `createIfAbsent` fallback tested; query + read before write; `id_sequences/worksheets` `last_allocated`, `reserved`, `never_reused`, `100001+`, collision check; reserve `worksheet_id`, `source_app`, `source_id`, `external_ref_id`, `content_hash`, `version`, `key_version`, `schema_version`; `safeDocId`. Return existing only + don't `.set`.
- [ ] **Step 4: Replace incomplete legacy importer.** Retain `importPedalionWorksheets` alias for `sms:importWorksheets`, but implement **real actual Pedalion source verified mapping**. `answer_keys.assignment_id→id`. Map `id`, `assignment_id`, `worksheetId`, `printed_id`, `printedId`, `original_slug`, `external_ref_id`, `name`, `title`, `subject`, `subject_id`, `grade`, `grade_level`, `gradeLevel`, `topic`, `type`, `kind`, `assessment_type`, `question_count`, `questions`, `options`, `correct`, `answer_sheet`, `answer_key`, `answerKey`, `answerKeyBubbles`, `answer_keys`, `answer_sheets`, `points`, `points_per_question`, `pointsPerQuestion`, `total_points`, `totalPoints`, `created_at`, `createdAt`, `created_by`, `teacher_id`, `school_id`, `class_id`, `pasms_user_id`, `source`, `source_app`, `term`.
- [ ] **Step 5: Convert printed + rendered output** + `answer_sheet`, `answer_sheet_url`, `printed_pdf_url`, `printed_qr_payload`, `printed`, `scannable`, `every_page`, `key_version`, `printed_id`. No QR rendering inside pure store if renderer separate Task 4.
- [ ] **Step 6: Backup + additive backfill** `scripts/migrate-pedalion-worksheets.mjs` reads source + outputs + backup + prints **names + counts + statuses only**; re-run `duplicate`, `skippedDuplicates`, `sync_pending`, `needs_review`, `conflict`, `errors`, `written`, `synced`; no overwriting + no renumber + no reuse + preserve fields + no printed key + no answer contents.
- [ ] **Step 7: Run tests + verify no original checkout changes.** Run migration test + full worksheet tests + `git diff --check`.
- [ ] **Step 8: Commit.**

### Task 3: Trusted server API + Firestore security + cloud Firestore connection + key/sheet read + event/outbox sync

**Files:**
- Create: `app/shared-worksheets-trusted.mjs`
- Create: `app/shared-worksheets-api.mjs`
- Create: `tests/shared-worksheets-trusted.test.mjs`
- Create: `tests/shared-worksheets-api.test.mjs`
- Create: `tests/worksheet-firestore-rules.test.mjs`
- Create: `tests/fixtures/shared-worksheet-cloud-seed.json`
- Create: `tests/fixtures/shared-worksheet-register-output.json`
- Create: `tests/fixtures/shared-worksheet-duplicate-output.json`
- Create: `tests/fixtures/shared-worksheet-conflict-output.json`
- Create: `tests/fixtures/shared-worksheet-key-output.json`
- Create: `tests/fixtures/shared-worksheet-event-output.json`
- Create: `tests/fixtures/shared-worksheet-class-glasses.json`
- Modify: `app/firebase-trusted.mjs`
- Modify: `firestore.rules`
- Modify: `firestore.server-only.rules`
- Modify: `firebase.json`
- Modify: `docs/shared-worksheets.md`

**Interfaces:**
- Consumes: `initFirebaseAdmin`, `resolveTrustedActor`, `can`, `createIfAbsent`, `safeDocId`, `scrub`, `rejectSecrets`, `gradeFromPercent`, `registerPedalionWorksheet`, `mintWorksheetId`, `putWorksheet`, `getWorksheet`, `listWorksheets`, `recordQuestionResults`, `WorksheetRegisterInput`, `WorksheetRegisterResult`.
- Produces trusted `registerSharedWorksheet(db, adminApp, idToken, input, opts)`, `registerPedalionSharedWorksheet`, `registerPedalionSharedQuiz`, `getSharedWorksheet`, `listSharedWorksheets`, `getWorksheetAnswerKey`, `recordSharedQuestionResults`, `publishSharedWorksheetEvent`, `processSharedWorksheetOutbox`.
```js
// `getWorksheetAnswerKey`, server-only teacher/admin + trusted Skorz caller.
async getWorksheetAnswerKey(db, adminApp, idToken, { worksheet_id }) -> {
  worksheet_id, key_version, answer_key, answer_sheet, question_ids,
  points_per_question, total_points, source_app, external_ref_id
}
```
- HTTP versioned routes `POST /v1/worksheets`, `POST /v1/quizzes`, `GET /v1/worksheets`, `GET /v1/worksheets/{worksheet_id}`, `PATCH /v1/worksheets/{worksheet_id}` explicit `version` no-overwrite + conflict, `POST /v1/worksheets/{worksheet_id}/publish`, `POST /v1/worksheets/{worksheet_id}/printed`, `GET /v1/worksheets/{worksheet_id}/answer-key`, `POST /v1/worksheets/{worksheet_id}/question-results`, `GET /v1/worksheets/{worksheet_id}/question-results`, `POST /v1/sync`, `GET /v1/sync/status`. Authorization `Authorization: Bearer <verified Firebase ID token>`; no token logging.
- Firestore rules: `match /worksheets/{worksheetId}` read admin + school teacher + permitted student safe rendering **no field split possible**, **student printed content separate trusted renderer**; `allow read: if isAdmin() || (hasSmsRole('teacher') && school match + teacher match)` etc; `allow write: if false`. Because `answer_key` + `answer_sheet` + student-safe `questions` in same `worksheets`, key read teacher/admin + trusted Skorz; no public student read of raw `worksheets`; trusted API strips key + prints separate + `safeRender`. Same `worksheets` readable teacher/admin scope; `question_results` + `assessment_results` own/permitted + teacher + admin school; `grades` existing + no `class_id`; `messages` permitted; `sync_outbox` + `audit` + `id_sequences` server-only. `worksheets.answer_key` teacher/admin + trusted Skorz.
- Cloud config `projectId:"pacific-atlantic-sms"`, Firestore `(default)`, `databaseId`, `region` **verify**, `serviceAccountPath` chmod600 outside repo, trusted `verifyIdToken`, server `role`, `school_id`, `teacher_id`, `student_id`, `pasms_user_id`, `class_id`, `source_app`, no `pedalion-edtech`, no `__proto__`, no secrets.
- Events `SharedWorksheetEvent {event_id,event_type,worksheet_id,source_app="pedalion",source_id,external_ref_id,pasms_user_id,teacher_id,school_id,class_id,kind,assessment_type,version,key_version,created_at,sync_pending,sync_status,sync_error,schema_version}`. `event_type=worksheet.created|worksheet.updated|worksheet.published|worksheet.printed|quiz.created|answer_key.ready|printed.ready|sync_failed|synced`. `sync_outbox` transaction + no duplicate `event_id`.
- Local PASMS adapters preserve `sync_pending`, `sync_status`, `synced_at`, `sync_error`, `sync_version`, `synced`, `written`, `duplicate`, `skippedDuplicates`.

- [ ] **Step 1: Write failing security + API + event + rules tests.** No client `role`, `teacher_id`, `school_id`, `student_id`, `pasms_user_id`, `class_id`, `worksheet_id` trusted; verified `verifyIdToken`; server `can`. `answer_key`, `answer_sheet`, `correct`, private printed key, printed key `answer_sheet`, `worksheet_id`, `external_ref_id`, key `answer|bubble`, `points_per_question`, `total_points`, source ids, result fields, `sync_pending`. Key only authorized; `scrub`; no secrets; no `__proto__`.
- [ ] **Step 2: Run test to verify it fails.** Run `node --test tests/shared-worksheets-trusted.test.mjs tests/shared-worksheets-api.test.mjs tests/worksheet-firestore-rules.test.mjs`.
- [ ] **Step 3: Implement trusted registration + scope + key + event + transaction.** No renderer key read. Return shapes exactly; no answer key in `list`, `register`, QR, printed student output, `sync_error`, `audit`, logs, messages.
- [ ] **Step 4: Connect production Firestore + emulator + verify cloud region + rules + backup + school scope + sandbox.** No live cloud `projects list` alone proves rules/credentials. Emulator `firebase emulators:exec --only firestore --project pacific-atlantic-sms`. No claim if `BLOCKED`.
- [ ] **Step 5: Implement durable event sync** `sync_outbox`, `event_id`, `request_id`, `client_request_id`, retry `sync_pending`, `sync_status`, `sync_error`, `synced_at`, `sync_version`, retries + backoff + replay + `conflict`, no duplicate.
- [ ] **Step 6: Run tests.** Run trusted + worksheet + rules + Firebase trusted tests.
- [ ] **Step 7: Commit.**

### Task 4: Pedalion-compatible `sms:importPedalionWorksheet` + `sms:importPedalionQuiz` + `sms:importWorksheets` + printed/QR + `sms:importPedalionScore` + renderer/preload boundary

**Files:**
- Modify: `app/electron/analytics-integrations.mjs`
- Modify: `app/electron/preload.cjs`
- Modify: `app/electron/main.mjs`
- Create: `tests/pedalion-worksheet-ipc.test.mjs`
- Create: `tests/pedalion-printed-worksheet.test.mjs`
- Create: `tests/pedalion-printed-quiz.test.mjs`
- Create: `tests/pedalion-online-assignment.test.mjs`
- Create: `tests/pedalion-online-quiz.test.mjs`
- Create: `tests/printed-qr-payload.test.mjs`

**Interfaces:**
- Consumes: `SharedWorksheetDraft`, `WorksheetRegisterResult`, `registerPedalionWorksheet`, `registerPedalionQuiz`, `mintPrintedQrPayload`, `getWorksheet`, `putWorksheet`, `recordQuestionResults`, `createPedalionScoreAdapter`, `gradeFromPercent`, `printedQrPayload`, `answer_sheet`, `answer_key`, `question_ids`, `points_per_question`, `total_points`, `worksheet_id`.
- Produces `sms:importPedalionWorksheet`, `sms:importPedalionQuiz`, `sms:importWorksheets`, `sms:importPedalionScore`, `sms:getWorksheets`, `sms:getQuestionResults`, `sms:recordQuestionResults`. Preload safe `importPedalionWorksheet`, `importPedalionQuiz`, `importWorksheets`, `importPedalionScore`, `getWorksheets`, `getQuestionResults`, `recordQuestionResults`.
```js
// sms:importPedalionWorksheet args
{
  kind:'assignment'|'worksheet', source_app:'pedalion', source_id, external_ref_id,
  pasms_user_id, teacher_id, school_id, class_id, subject, subject_id, grade,
  grade_level, gradeLevel, topic, title, name, assessment_name, assessment_type,
  term, question_ids, questions, answer_key, answer_sheet, points_per_question,
  total_points, created_at, created_by, rendered, printed, scan_required,
  sync_pending, version, key_version, client_request_id
}
// sms:importPedalionQuiz args = above + kind:'quiz'|'test' + verified online + printed variants + question_results?
```
- `sms:importPedalionScore` existing score path unchanged + `worksheet_id` required when shared scan + `external_ref_id`, `sync_pending`, no `letter/passed/level`. `sms:importWorksheets` legacy file import retained. `renderer` gets no `answer_key`.
- **Printed contract** returned `printed_qr_payload=worksheet_id`, `printed_id=worksheet_id`, `printed_pdf_url`, `answer_sheet_url`, `printed_answer_sheet`, `printed_content`, `student_safe`, `no_correct_answers`, `printed`, `scannable`, `every_page`, `key_version`. QR payload no answers + no secrets + no student data. Rendered printed student output has no correct answers. Answer key printed teacher-admin only.

- [ ] **Step 1: Write failing IPC + printed + online tests.** One printed assignment, one printed quiz, one online assignment, one online quiz; `__unreviewed__`; `sync_pending`; no PASMS student; class + teacher + school + `pasms_user_id`; no `student_id` needed for worksheet; no secrets. Ensure no renderer key read.
- [ ] **Step 2: Run test to verify it fails.** Run `node --test tests/pedalion-worksheet-ipc.test.mjs tests/pedalion-printed-worksheet.test.mjs tests/pedalion-printed-quiz.test.mjs tests/pedalion-online-assignment.test.mjs tests/pedalion-online-quiz.test.mjs tests/printed-qr-payload.test.mjs`.
- [ ] **Step 3: Register Pedalion assignment + quiz + worksheet + test + printed + online + hybrid.** `registerPedalionWorksheet`, `registerPedalionQuiz`, `registerPedalionWorksheet`, `sms:importPedalionWorksheet`, `sms:importPedalionQuiz`, `sms:importWorksheets`, `sms:importPedalionScore`. `source_app="pedalion"`, `external_ref_id`, `source_id`, `id`, `assignment_id`, `worksheetId`, `worksheet_id`, `printed_id`, `printedId`, `shared_worksheet_id`, `sharedWorksheetId`, `assessment_name`, `subject`, `term`, `class_id`, `school_id`, `teacher_id`, `pasms_user_id`.
- [ ] **Step 4: Emit printed + answer sheet + QR + key + per-question + points.** Printed output + answer sheet + printed key + QR payload `worksheet_id`. No key in QR + no correct answers in student output + printed content + `answer_sheet` + printed `answer_sheet`.
- [ ] **Step 5: Per-question + result output + feedback.** Existing `sms:importPedalionScore` + `recordQuestionResults`, add `question_results`, `questionWritten`, `incorrect_items`, `feedback_note`, `corrections`, `message`, `sync_pending`, `synced`, `sync_status`, `sync_error`, no duplicate + no overwriting. Confirmed `source_app="pedalion"` only when verified; otherwise `sync_pending`, `needs_review`.
- [ ] **Step 6: Publish cloud + local events** or local `sync_pending`. No automatic grade invention.
- [ ] **Step 7: Run full test + renderer + preload smoke.**
- [ ] **Step 8: Commit.**

### Task 5: Skorz + Class Glasses + PASMS cross-app compatibility + per-question + feedback + no-duplicate + `gradeFromPercent`

**Files:**
- Modify: `app/electron/analytics-integrations.mjs`
- Modify: `app/analytics-extended.mjs`
- Modify: `app/electron/main.mjs`
- Modify: `docs/cross-app-e2e.md`
- Modify: `scripts/cross-app-e2e-preflight.mjs`
- Modify: `tests/cross-app-e2e.test.mjs`
- Modify: `tests/cross-app-e2e-preflight.test.mjs`
- Modify: `tests/analytics-all-phases.test.mjs`
- Create: `tests/shared-worksheet-skorz.test.mjs`
- Create: `tests/shared-worksheet-class-glasses.test.mjs`

**Interfaces:**
- Consumes `sms:importSkorzScan`, `sms:importPedalionScore`, `sms:importClassGlasses`, `sms:getAnalytics`, `sms:getQuestionMissStats`, `createSkorzScanAdapter`, `createPedalionScoreAdapter`, `classGlassesToAnalytics`, `questionMissStats`, `worksheetAnalytics`, `buildAssessmentBreakdown`, `getWorksheet`, `listWorksheets`, `getWorksheetAnswerKey`.
- Produces verified `SkorzScanInput`, `SkorzReview`, `ConfirmedPrintedScan`, `ClassGlassesSharedWorksheetRecord`, `PedalionSharedWorksheetRecord`, shared `worksheet_id`, `external_ref_id`, `question_results`, `feedback`, `message`, `sync_pending`, `synced`, `duplicate`, `conflict`, `sync_status`.
- `SkorzScanInput { confirmed:true, worksheet_id, student_id, class_id, teacher_id, school_id, pasms_user_id, scanned_at, date_taken, subject, subject_id, term, assessment_name, assessment_type, points_scored, points_possible, percent, score_percent, question_results, detections, answers, results, incorrect_items, feedback_note, corrections, external_ref_id, scan_id, key_version, printed_id, printed_qr_payload }`.

- [ ] **Step 1: Write failing shared `worksheet_id` + key + result + no-duplicate + no-overwriting + confirmation tests.** `__unreviewed__`; `confirmed`; `__unreviewed__` in `detections`, `answers`, `question_results`, `results`; no key retype; `answer_key` from `worksheets`; `question_ids`; `points_per_question`; `total_points`; `answer_sheet`; key `answer|bubble`; `q1...`; `key_version`; score recompute; per-question `points_awarded`, `points_possible`, `correct`, `response`, `question_id`, `student_id`, `worksheet_id`, `subject_id`, `term`, `graded_by`, `graded_at`, `external_ref_id`, `class_id`, `teacher_id`.
- [ ] **Step 2: Run test to verify it fails.** Run `node --test tests/shared-worksheet-skorz.test.mjs tests/shared-worksheet-class-glasses.test.mjs tests/cross-app-e2e.test.mjs`.
- [ ] **Step 3: Extend current adapters** not parallel grading. `gradeFromPercent`. `class_id` + `student_id`, `school_id`, `teacher_id`, `worksheet_id`, `external_ref_id`.
- [ ] **Step 4: Confirm `class_id` + roster + classes.student_ids + teacher + school + student + `sync_pending`.** `student not linked to class`; `class_id required`; no invented. No `class_id` on persisted grade. `submitGrade`.
- [ ] **Step 5: Feedback + `messages`.** `Assignment feedback: <assessment_name>`, `to_student_id`, `to_pasms_user_id`, `student_id`, `subject`, `body`, `created_at`, `source_app`, `external_ref_id`, `worksheet_id`, `incorrect_items`, `corrections`, `feedback_note`, `teacher/scan reference`. No `feedback` without `confirmed`.
- [ ] **Step 6: Class Glasses normalize + aggregate + term + school + grade + subject + teacher + class + worksheet + per-question.** `assessmentName`, `pointsScored`, `pointsPossible`, `percent`, `score_percent`, `studentId`, `classId`, `worksheet_id`, `external_ref_id`, `source_app`, `subject`, `term`, `source`, shared ids. `records`, `summaries`, `classes`, `students`, `worksheet_id`, `class_id`, `school_id`, `teacher_id`, `pasms_user_id`. `gradeFromPercent`. No invented `contribution`, `final`, `letter`, `passed`, `level`, `class_id`. **Term 1 + Term 2; Term 3 excluded.** No sample + no-data + PASMS empty state + no aggregate names.
- [ ] **Step 7: Preflight + E2E + duplicate + no-overwriting + secret scan.**
- [ ] **Step 8: Run tests + commit.**

### Task 6: Real cross-app printed + online E2E verification artifacts + hardening + docs + commit

**Files:**
- Create: `docs/superpowers/plans` no extra product changes; verification artifacts **not committed**; use `/tmp/opencode` only + `/home/anthony/Documents/Anthony` for user artifacts.
- Modify: `docs/cross-app-e2e.md`
- Modify: `docs/shared-worksheets.md`
- Modify: `docs/pasms-handoff-notes.md`
- Modify: `tests/cross-app-e2e.test.mjs`
- Modify: `scripts/cross-app-e2e-preflight.mjs`

**Interfaces:**
- Consumes actual `CLASS_GLASSES_EXPORT`, `SKORZ_SCAN`, `SKORZ_WORKSHEET`, `SKORZ_REVIEW`, `PEDALION_ASSESSMENT`, `PEDALION_WORKSHEET`, `PEDALION_QUIZ`, `PEDALION_PRINTED`, `PEDALION_ONLINE`, `PEDALION_RENDERED`, `PEDALION_PRINTED_PDF`, `PEDALION_ANSWER_SHEET`, `PEDALION_PRINTED_KEY`, `PEDALION_QR_SCAN`, `PEDALION_PRINTED_QR`, `SHARED_WORKSHEET_ID`, `external_ref_id`, `pasms_user_id`, `student_id`, `school_id`, `class_id`, `teacher_id`, `worksheet_id`, `answer_key`, `answer_sheet`, `question_ids`, `points_per_question`, `total_points`, `question_results`, `feedback`, `scan`, `render`, `classGlasses`, `pedalion`, `skorz`, `confirmed`, `sync_pending`, `needs_review`.
- Produces `preflightCrossAppE2E` `BLOCKED` vs `READY_FOR_REAL_E2E`, **not `PASS`**, explicit `missing`, `checks`, `next`, `sync_pending`, `needs_review`, `conflict`.
- Real E2E **one shared printed assignment + printed quiz + online assignment + online quiz + test + worksheet**, matching `worksheet_id`, matching printed + rendered + key + answer sheet + per-question + points + printed QR + QR scan + key match + `key_version`, matching `SKORZ_WORKSHEET`, `SKORZ_SCAN`, `SKORZ_REVIEW`, `PEDALION_ASSESSMENT`, `PEDALION_WORKSHEET`, `CLASS_GLASSES_EXPORT`, `PEDALION_ASSESSMENT`, `PEDALION_ASSESSMENT`, `source_app`, `external_ref_id`, `school_id`, `teacher_id`, `class_id`, `pasms_user_id`, `student_id`, `subject`, `term`, `assessment_name`, `assessment_type`, `points_scored`, `points_possible`, `percent`, `score_percent`, `date_taken`, `scanned_at`, `incorrect_items`, `feedback_note`, `question_results`, `sync_pending=false`.

- [ ] **Step 1: Check actual artifacts; report BLOCKED.** Run `node scripts/cross-app-e2e-preflight.mjs`. Currently `BLOCKED`; no `CLASS_GLASSES_EXPORT`, no matching printed `PEDALION_PRINTED_PDF`, printed QR, printed `worksheet_id`, printed answer sheet, matching `answer_key`, matching `answer_sheet`, verified `question_id`, `points_per_question`, `total_points`, confirmed `SKORZ_SCAN`, `SKORZ_WORKSHEET`, `SKORZ_REVIEW`, `PEDALION_ASSESSMENT`, `PEDALION_WORKSHEET`, `PEDALION_QUIZ`, `SHARED_WORKSHEET_ID`.
- [ ] **Step 2: Produce real artifacts.** Pedalion printed + scannable + rendered + printed answer sheet + private key + QR + per-question + points + shared `worksheet_id` + `worksheets`; Skorz confirmed scan + review `__unreviewed__` cleared + `question_results` + `feedback`; Pedalion per-student + per-question verified + `external_ref_id`; Class Glasses `.classglasses.json`. No screenshots/stubs/synthetic + `PASS`.
- [ ] **Step 3: Run real E2E.** Call `sms:importPedalionWorksheet`, `sms:importPedalionQuiz`, `sms:importPedalionScore`, `sms:importSkorzScan`, `sms:importClassGlasses`, `sms:getAnalytics`, `sms:getQuestionMissStats`. Verify gradebook + `worksheets`, `assessment_results`, `question_results`, `grades`, `messages`, per-student + per-class + per-subject + per-teacher + per-term + per-worksheet + per-question + `feedback`, `gradeFromPercent`, no caller `letter/passed/level`, no `class_id`, no key in student output + QR + logs + printed student + `sync_pending`.
- [ ] **Step 4: Re-run duplicates + no-overwriting + conflict + secret scan + no invented + sync pending.** Same retry no `written`, `duplicate`, `skippedDuplicates`, no result duplicate; same `external_ref_id`; same `worksheet_id`; changed conflict no overwrite; no linked student `sync_pending`; `__unreviewed__`.
- [ ] **Step 5: Accessibility + i18n + printed render + QR scan + test typecheck/lint + printed key + no key exposure** if Pedalion/Skorz touched in separate approved plan; no shared Language + Color redesign.
- [ ] **Step 6: Final verification.** Run `node --test tests/*.test.mjs`, `npm run dist`, `SMOKE=1`, `git diff --check`, secret scan, `git add -A`, `git commit`. No `git push`, no `git merge`, no claim real E2E if `BLOCKED`.
- [ ] **Step 7: Save checkpoint + handoff + `PASMS-HANDOFF` + `PEDALION-ATTENTION` + `CHANGE-NOTE`**; no secrets.

## Plan self-review

- **Spec coverage:** canonical registry + `worksheet_id` + printed + QR + `answer_key`, `answer_sheet`, `question_ids`, `points_per_question`, `total_points`, assignment + quiz + worksheet + test + exam + printed + online, Pedalion `id` + `assignment_id` + `worksheetId` + `printed_id` + `printedId` + `external_ref_id`, printed + scan + `worksheet_id` + QR + key + answer sheet + printed content, per-question + result + feedback + grade + messages, Class Glasses + Skorz + PASMS + Pedalion, no duplicate + no overwriting + no secrets + no invented + no payment, scaling + security + scope + event + migration + backup + observability + versioning + retries + verified cloud + real E2E, branch + `sync_pending`.
- **Type consistency:** `worksheet_id` numeric 6-digit string; `printed_qr_payload=worksheet_id`; `printed_id=worksheet_id`; `source_app`; `external_ref_id`; `score_percent=percent`; `points_scored` + `points_possible`; `question_results`; `key_version`; `sync_pending`. `registerPedalionWorksheet`, `registerPedalionQuiz`, `mintWorksheetId`, `putWorksheet`, `getWorksheet`, `listWorksheets`, `recordQuestionResults`, `getWorksheetAnswerKey`, `sms:importPedalionWorksheet`, `sms:importPedalionQuiz`, `sms:importPedalionScore`, `sms:importWorksheets`, `sms:importSkorzScan`, `sms:importClassGlasses`, `sms:getAnalytics`.
- **Corrections:** not claim current Pedalion importer reads actual source; not claim current `answer_sheet` string = verified key; not claim `points=1` + `points=20` + `110`; not claim printed QR + numeric `worksheet_id` + key + rendered + QR scan + key match currently; not claim QR `worksheetId` enough; not claim Firestore cloud + region + rules + credentials + real auth; not claim Pedalion + Skorz + Class Glasses real output; not claim per-question `sms:importPedalionScore` currently; not claim `recordQuestionResults` no-overwrite currently; `recordQuestionResults` existing `.set` retry re-grade update must change to explicit `duplicate` + `conflict`, no silent overwriting.
- **Execution handoff:** Plan complete and saved; please review. **Recommend `subagent-driven-development`,** because multiple independent tasks + contracts + security + migration + cross-app tests benefit from fresh review per task + whole-branch review; high shipped-mistake cost. Or choose **`executing-plans`,** which implements every task in session + final review. No execution method supplied yet; no implementation started.
