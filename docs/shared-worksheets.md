# Shared Worksheets — PASMS + Pedalion + Skorz + Class Glasses

**Canonical hierarchy:** `PASMS → Pedalion → Skorz → Class Glasses`. PASMS first + focus point + matching + scoring + matching output; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components.

**Status:** Pure contracts + atomic registry + trusted API + event sync + Firestore rules implemented locally; tests + Firestore emulator verified. **Shared cloud `pacific-atlantic-sms` not written or deployed; region + current live rules + trusted service + backups + real auth + real printed + cross-app artifacts + real E2E `BLOCKED`.** No secrets; no payment; no Pedalion repo changes.

```txt
CHANGE-NOTE 2026-12-08
CHANGED: Document scalable shared cloud `worksheets` + `worksheet_keys` optional + `question_results` + `assessment_results` + `grades` + `messages` + `sync_outbox` + `audit` + `id_sequences`, trusted API, QR + printed + key + sheet + per-question, migration + scaling + verified checks.
CURRENT-GOAL: Every Pedalion assignment + quiz + worksheet + test created reaches PASMS + Skorz + Class Glasses shared `worksheet_id`; printed + online; scalable; no duplicate + no overwriting + no invented + `sync_pending`.
OTHER-APPS: Pedalion register + print + emit; Skorz `answer-key` + printed answer sheet + scan + `__unreviewed__` + `confirmed`; Class Glasses normalized aggregate; PASMS grade + analytics + messages.
PEDALION-ATTENTION: Reserve numeric `worksheet_id` before print; printed + scannable QR `worksheet_id`; no correct answers + no key in QR + student output; verified rendered + key + `answer_sheet` + per-question + `question_id` + `points_per_question` + `total_points` + `key_version`; match `answer_keys.assignment_id→id`; preserve legacy + `sync_pending`; no secrets.
VERIFY: node --test tests/*.test.mjs; Firestore emulator `firestore.rules`; npm run dist; SMOKE=1; `preflightCrossAppE2E`; cloud region + rules + credentials + backup + real E2E.
```

```txt
PASMS-HANDOFF:
from_app: PASMS
to_app: Pedalion
status: in-progress
what: Shared cloud Firestore + trusted API + canonical worksheets + printed + QR + key + sheet + per-question + live sync + migration implemented locally; cloud + real E2E blocked.
data_contract: worksheet_id,answer_key,answer_sheet,question_ids,points_per_question,total_points,source_app,external_ref_id,pasms_user_id,student_id,school_id,class_id,teacher_id,assessment_name,assessment_type,subject,term,points_scored,points_possible,percent,score_percent,date_taken,scanned_at,incorrect_items,feedback_note,question_results,sync_pending
notes: PASMS mints numeric 6-digit worksheet_id; `gradeFromPercent`; no `letter/passed/level`; no `class_id` on `/grades`; no overwriting + no duplicate + no secrets + no invented + `sync_pending`; Skorz `__unreviewed__` + `confirmed`; Term 1 + Term 2; Term 3 excluded.
date: 2026-12-08
author: OpenCode
```

```txt
PEDALION-ATTENTION:
Pedalion must call `POST /v1/worksheets` or `POST /v1/quizzes`; printed + scan-able output must verify `worksheet_id`, printed `worksheet_id`, printed QR `worksheet_id`, printed `answer_sheet`, printed student content no correct answers, private `answer_key`, `question_id`, `points`, `points_per_question`, `total_points`, `rendered`, `rendered_printed_content`, `key_version`, `printed_pdf_url`, `answer_sheet_url`, `key match`, `QR scan`, `answer sheet match`. Online + printed + hybrid + assignment + quiz + worksheet + test + exam + benchmark + project + other. No Pedalion repo changes made.
```

## Canonical location

Shared Firebase project **`pacific-atlantic-sms`**, Firestore Native `(default)`, collection `/worksheets`. **Not `pedalion-edtech`.** Current PASMS standalone uses `app/local-firestore.mjs` + `app.getPath('userData')/pacific-atlantic-sms.json`. The verified Firebase CLI project exists; **Firestore region + current live rules + deployed project + credentials + backups + quota + billing + multi-tenant production test are unverified.**

### Collections

```text
worksheets/{worksheet_id}                 shared printed + online + scan registry
  worksheet_id                             unique stable numeric 6-digit string `100001`, `100042`, ...
  printed_id=worksheet_id
  printedId=worksheet_id
  shared_worksheet_id=worksheet_id
  sharedWorksheetId=worksheet_id
  printed_qr_payload=worksheet_id           plain numeric `worksheet_id`, no answers + no secrets + no student data; printed pages QR per page + human-readable id; optional verified JSON `{worksheet_id,source_app}` only if Skorz verifies
  printed=true/false scannable every_page printed_pdf_url answer_sheet_url
  printed_answer_sheet=printed blank answer sheet; printed key teacher-admin only
  answer_key                                server-side teacher/admin + trusted Skorz; `q1...qN.answer|bubble`, `points`; no QR + no student printed output + no public + no renderer + no messages + no logs + no commits + no screenshots + no chat
  answer_sheet                              printed blank answer sheet + printed scan target + stored key compatibility; separate from answer key; no correct answers in student sheet
  answer_sheet_url answer_key_ref?          answer key not exposed publicly; canonical key read `answer-key`
  question_ids[q1...] question_count
  questions                                 rendered printed content + options; private source `correct` preserved additively but not returned by safeRender; no correct answer in student rendered output
  points_per_question total_points key_version
  kind=assignment|quiz|worksheet|test|exam|benchmark|project|other
  assessment_type=assignment|quiz|test|exam|benchmark|worksheet|scan|project|other
  format=printed|scan|online|hybrid
  source=pedalion source_app=pedalion source_id original id source_type source_filename
  original_slug id assignment_id worksheetId printed_id printedId shared_worksheet_id sharedWorksheetId external_ref_id
  printed_id_verified rendered rendered_printed rendered_printed_content printed_content rendered_content no_correct_answers
  title name assessment_name subject subject_id grade grade_level gradeLevel topic term
  pasms_user_id teacher_id school_id class_id created_by created_at created_at_source? updated_at
  version key_version schema_version content_hash
  sync_pending sync_status synced_at sync_error sync_version client_request_id request_id
  every printed + scan-able assignment + quiz + worksheet + test + rendered + key + sheet + per-question + points + printed id + QR + key version
worksheet_keys/{worksheet_id}             optional separate key scaffold; server-only; canonical implemented key is worksheets.answer_key
question_results/{safe_id}                per-student per-question
  worksheet_id student_id question_id correct points_awarded points_possible response
  subject_id term graded_by graded_at source_app external_ref_id class_id teacher_id school_id pasms_user_id
  no __unreviewed__; confirmed scan only; no secrets; no silently overwriting + no duplicate result `external_ref_id`, `worksheet_id`, `student_id`, `question_id`, `scan`; no invented
assessment_results/{external_ref_id}      per-student + per-worksheet + per-class + per-subject + per-teacher + per-term + per-question source
  worksheet_id printed_id external_ref_id source_app pasms_user_id student_id school_id teacher_id class_id assessment_name assignment_name name
  assessment_type subject subject_id term grade grade_level gradeLevel points_scored pointsScored points_possible pointsPossible percent score_percent
  date_taken scanned_at graded_at graded_by incorrect_items feedback_note corrections question_results sync_pending sync_status synced_at sync_error sync_version
grades/{grade_id}                         `gradeFromPercent`; `student_id`, `teacher_id?`, `subject_id?`, `score_percent`, `letter`, `passed`, `level`, `term?`, `graded_by`, `graded_at`
  no class_id; no caller letter + passed + level + grade + grading_scale + roundedPercent; `class_id` only roster + analytics; no secrets; no invented
messages/{message_id}                     `Assignment feedback: <assessment_name>`, `to_student_id`, `to_pasms_user_id`, `student_id`, `subject`, `body`, `created_at`, `source_app`, `external_ref_id`, `worksheet_id`, score summary + incorrect + corrections + teacher/scan reference + `feedback_note`; permitted child + participant reads
sync_outbox/{event_id}                    `event_id`, `event_type`, `worksheet_id`, `source_app=pedalion`, `source_id`, `external_ref_id`, shared ids, `kind`, `assessment_type`, `version`, `key_version`, `created_at`, `sync_pending`, `sync_status`, `synced_at`, `sync_error`, `sync_version`, `retry_count`, `next_retry_at`, `client_request_id`, `request_id`, `schema_version`
audit/{event_id}                          append-only trusted no key + no secrets + no printed key + no rendered key + no logs key + no messages key
id_sequences/worksheets                   `last_allocated`, `reserved_count`, `never_reused`, `schema_version`; monotonic; no six-digit cap issue only 999999 reached; no reuse + no per-app max + no collision; gaps okay
```

### `worksheet_id`, QR, printing, answer key/sheet, per-question, printed + online

- **`worksheet_id`** numeric 6-digit string, unique + stable + never reused + no renumber + no re-render + no re-import + no edit + no reprint key change. PASMS `mintWorksheetId(db,opts)` transactionally allocates + reserves; `createIfAbsent`; source uniqueness `source_app + source_id`, `source_app + external_ref_id`, `external_ref_id`, `worksheet_id`, result `external_ref_id`, per-question id. `external_ref_id` separate per scan + result + `source_app`. Legacy `id`, `assignment_id`, `worksheetId`, `printed_id`, `printedId`, `printedId`, `shared_worksheet_id`, `sharedWorksheetId`, `original_slug`, `printed_id`, `worksheet_id`, `external_ref_id` preserved additively.
- **QR payload minimum plain numeric `worksheet_id`.** Recommended verified JSON `{worksheet_id,source_app}`; legacy `worksheetId`, `assignmentId`, `id`, `printed_id`, `printedId`, `shared_worksheet_id`, `sharedWorksheetId` migration alias. Current Pedalion Worksheet Studio legacy QR `{worksheetId,openMath}` + slug must change; QR `worksheetId`, not `worksheet_id`, insufficient. No answer + no answer key + no secrets + no student data + no private links + no payment in QR. Printed human-readable `worksheet_id`, QR per printed page + per assignment + per quiz + per worksheet + per test, QR per page preferred; min QR per printed + multipage; printed blank answer sheet + printed key teacher-admin only. Printed QR + key + rendered + `answer_sheet` + `worksheet_id` printed output only after reservation + verification. Manual `worksheet_id`.
- **Answer key + sheet + per-question + points.** `answer_key.qN.answer|bubble`, `points`, accepted variants, `answer_sheet`, printed blank answer sheet + private printed key + answer key source + `answer_keys`, `answer_sheets`, `answerKey`, `answerKeyBubbles`, `answerSheet`, `answerSheetBubbles`, `answerKey`. Pedalion numeric `correct` `0 <= correct < options.length`, `options[correct]`, key `answer`, `bubble`, `points`, verified match + rendered + printed + answer sheet + per-question + `question_id`, `points_per_question`, `total_points`, `points`, `question_count`, `options`, `correct`, rendered + printed output match + `key_version`. No `points=1`, `points=20`, `points=...`, `total_points` invention; assignment-level `points` not assumed per-question. `answer_keys.assignment_id→id`. Unsupported `short_answer`, `matching`, `ordering`, `fill_in_blank`, other + non-bubble + short + matching + ordering + fill-in + partial + project + online-only output `needs_review` + `sync_pending`, preserve rendered + key + points; no pretend auto-grade. Online + printed + scan + hybrid + printed + online quizzes + assignments + tests + worksheets + exams + benchmarks + projects + other registered; `sync_pending` when no PASMS identity + no school + no teacher + no key + no sheet + no rendered + no printed + no QR + no `worksheet_id`.
- **Printed render safe.** `safeRenderWorksheet` + `safeWorksheetForStudent` + `safeRender` strips `answer_key`, `answerKey`, `answerKeyBubbles`, `answer_sheet`, `answerSheet`, `answer_sheets`, `answer_keys`, `correct`, `answer`, `answer_sheet_key`, `printed_key`, rendered private `rendered_printed_content`, `printed_content`, `rendered_content`, `rendered`, `sync_error`, secrets, `__proto__`, `prototype`, `constructor`. `answer_sheet_url` blank sheet + `printed_pdf_url` student printed PDF allowed. `getSharedWorksheet` returns safe render; raw Firestore `worksheets` not public. `getWorksheetAnswerKey` separate authorized output `answer_key`, `answer_sheet`, `question_ids`, `points_per_question`, `total_points`, `key_version`, `worksheet_id`, `source_app`, `external_ref_id`.
- **Printed + online** canonical records + `sync_pending` + `sync_status` + `synced_at` + `sync_error` + `sync_version` + `synced` + `written` + `duplicate` + `skippedDuplicates`. No silently dropped + no silently local-only.

## `worksheet_id` minting + no overwrite + conflict + duplicate + migration

`mintWorksheetId` uses Firestore `runTransaction` cloud or local `transaction`, `id_sequences/worksheets`, `last_allocated`, `reserved_count`, `never_reused`, collision check, `createIfAbsent`, safe `safeDocId`, no `__proto__`, no random + no per-app + no local max. `putWorksheet` reads `worksheet_id`, `source_app + source_id`, `source_app + external_ref_id`, `printed_id`, `external_ref_id`, `source_id`, checks `content_hash`, checks `version`, checks no duplicate; identical retry `duplicate`, `skippedDuplicates`, `written=0`, `synced`; changed `conflict`, `no overwriting`, `no silently merging`, `no silently overwriting`; no `worksheet_id` reuse + no renumber + no reuse. `registerPedalionWorksheet` `registerPedalionQuiz`, `registerSharedWorksheet`, `registerPedalionSharedWorksheet`, `registerPedalionSharedQuiz`.
`updateSharedWorksheet` explicit integer `version`, no-overwrite + conflict + `version+1`, protected `answer_key`, `answer_sheet`, `answerKey`, `answerKeyBubbles`, `answerSheet`, `answer_keys`, `answer_sheets`, `answer_sheet_key`, `question_ids`, `questions`, `points_per_question`, `total_points`, `printed_qr_payload`, `printed_id`, `printedId`, `printed_id_verified`, `key_version`, `printed`, `scannable`, `rendered`, `rendered_printed_content`, `printed_content`, `rendered_content`, `no_correct_answers`, `worksheet_id`, `id`, `assignment_id`, `worksheetId`, `original_slug`, `printed_id`, `printedId`, `shared_worksheet_id`, `sharedWorksheetId`, `source`, `source_app`, `source_id`, `source_type`, `external_ref_id`, `created_at`, `created_by`, `teacher_id`, `school_id`, `class_id`, `pasms_user_id`, `kind`, `assessment_type`, `sync_*`, `version`. Only safe metadata + printed + printed key URLs + answer sheet URL patches.
`migratePedalionWorksheets`, `importPedalionWorksheets`, `scripts/migrate-pedalion-worksheets.mjs`.

**Actual Pedalion verified:** `/home/anthony/Desktop/Edtech Products`. `assignments_complete/english_assignments.json` + `answer_keys.json`; currently verified **70 + 77**, not 110. `id`, `assignment_id`, `worksheetId`, `printed_id`, `printedId`, `name`, `title`, `subject`, `subject_id`, `grade`, `grade_level`, `gradeLevel`, `topic`, `type`, `kind`, `assessment_type`, `question_count`, `questions`, `options`, `correct`, `answer_sheet`, `answer_key`, `answerKey`, `answerKeyBubbles`, `answer_keys`, `answer_sheets`, `points`, `points_per_question`, `pointsPerQuestion`, `total_points`, `totalPoints`, `created_at`, `createdAt`, `created_by`, `teacher_id`, `school_id`, `class_id`, `pasms_user_id`, `source`, `source_app`, `term`. `answer_keys` `answer_sheet` currently string + `assignment_id→id`; no verified per-question key + rendered printed + QR + answer sheet + points + key match; actual run in temp DB gave **70 `needs_review` + `sync_pending`**; no invented.

**Migration safe.** Additive backfill preserves `id`, `assignment_id`, `worksheetId`, `printed_id`, `printedId`, `external_ref_id`, `printed`, `answer_key`, `answer_sheet`, `answer_keys`, `answer_sheets`, `answerKey`, `answerKeyBubbles`, `answerSheet`, `original_slug`, `version`, `key_version`, `sync_*`, `source`, `source_app`, `rendered`, `rendered_printed_content`, `printed_pdf_url`, `answer_sheet_url`, `printed_qr_payload`, original printed + printed key + answer sheet references, original + legacy fields. Backup before writing `backupPath`, `BACKUP_PATH`, chmod600; backup may contain answer key + student data server-side; never commit backup + never print key. Re-run `duplicate`, `skippedDuplicates`, `conflict`, `sync_pending`, `needs_review`, `errors`, `written`, `synced`, `sync_status`, `sync_error`, `synced_at`, `sync_version`. Backup + restore + referential + secret scan + `checkReferences`, no data loss. `sync_pending` + no invented when unverified + no PASMS linked + `pasms_user_id` + `student_id` + `school_id` + `teacher_id` + `class_id` + `worksheet_id` + `external_ref_id` + `synced`.

CLI local pilot:
```sh
PEDALION_REPO='/home/anthony/Desktop/Edtech Products' \
PASMS_DATA_FILE=/tmp/opencode/pasms-shared-worksheets.json \
BACKUP_PATH="$HOME/Documents/Anthony/pasms-worksheets-backup.json" \
node scripts/migrate-pedalion-worksheets.mjs
```
Optional `PEDALION_PRINTED_OUTPUTS`, `PEDALION_RENDERED`, `PEDALION_ASSIGNMENTS`, `PEDALION_ANSWER_KEYS`, `TEACHER_ID`, `SCHOOL_ID`, `PASMS_USER_ID`. Output prints names + counts + safe `worksheet_id` + status + error codes only; no key + answer sheet + rendered key + secrets + student data. Production uses trusted cloud API not renderer local key.

## Trusted identity + server-only security + school + teacher + scope

`resolveTrustedActor`: server verifies Firebase ID token `verifyIdToken`; `uid` from verified token, **never** request `pasms_user_id`, `role`, `teacher_id`, `school_id`, `class_id`, `student_id`, `worksheet_id`, `created_by`, `source_app`, `printed_id`, `printed_qr_payload`, `version`, `key_version`, `sync_*`. Server `/users/{uid}.role` `admin|teacher|student|parent`, `school_id`, `teacher_id`, `student_id`, `user_id`, `trusted_apps`. `can(actor,action,resource)`. `registerSharedWorksheet` server `created_by`, `pasms_user_id`, `teacher_id`, `school_id`, `class_id`. No client claimed `role`, `teacher_id`, `school_id`, `class_id`, `pasms_user_id`, `worksheet_id`.
**Teacher** own school + worksheets + scans + `teacherMatches`, `schoolMatches`, `school_id`, `teacher_id`, `class_id`, `classes.student_ids`, `classes.teacher_id`, `classes.school_id`, `class_id`, `student_id`. **Admin** school-wide server `role`, verified + `can`. **Student + parent** own + permitted child printed + results `student_id`, `to_pasms_user_id`, `to_student_id`, `pasms_user_id`, `school_id`, `class_id`, `isParentOf`, `parents`; no raw key. **Trusted Skorz** server profile `trusted_apps` includes `skorz`, not client `trusted_skorz`. **Class Glasses** reads only authorized aggregate + per-question + shared ids + `source_app`.
Firestore `firestore.rules`, `firestore.server-only.rules`, `firestore.server-only`, `firestore`, `firebase.json`; currently `firebase.json` points **`firestore.server-only.rules`**. Choose `firestore.rules` + trusted API + no client writes + scope reads; `firestore.server-only.rules` stronger server-only. Firestore cannot restrict individual fields inside readable `worksheets`; **`answer_key`, `answer_sheet`, `correct`, `rendered` private output** in same raw document means raw reads can't hide key; `safeRender` output is separate. No secrets anywhere + `rejectSharedWorksheetSecrets`, `rejectSecrets`, `scrubSharedWorksheetSecrets`, `scrub`, `SCRUB_KEY_RE`, `FORBIDDEN_KEY`, `api_key`, `password`, `secret`, `token`, `credential`, `private key`, `service account`, `client_secret`, `session`, `cookie`, `authorization`, `__proto__`, `prototype`, `constructor`, `__proto__`. No `__proto__`. No answer contents printed in logs + commits + chat + screenshots + QR + messages + `sync_error` + `audit` + migration + renderer + student output.

**App Check + sandbox + staging + emulator + rate limiting + school + teacher test + no payment.**

## Cloud Firestore setup + trusted server + region + backups + verification

1. Verify `firebase projects:list`; `pacific-atlantic-sms`; `firebase use pacific-atlantic-sms`; **not `pedalion-edtech`.** `firebase firestore:databases:list`. **Verify region**; do not assume `asia-southeast3`, Spark + Blaze + quota + billing + `[Not specified]`.
2. Choose rules file + indexes + `firestore` + `firestore.server-only`; verify `firebase.json`. Deploy only after `firebase emulators` + rules tests + backup.
3. Service account stays **chmod 600 outside repo**, `serviceAccountPath`, `projectId`, `databaseId`, `region` verify, `pacific-atlantic-sms`; never paste key + secret + `opencode.json` + Firebase admin key in chat/logs/repo.
```js
import { createSharedCloudFirestore } from './app/shared-worksheets-trusted.mjs';
const db = await createSharedCloudFirestore({
  serviceAccountPath: process.env.PASMS_SERVICE_ACCOUNT_PATH, // chmod600 outside repo
  projectId: 'pacific-atlantic-sms',
  // databaseId: '(default)',
});
```
`initFirebaseAdmin` uses Firebase Admin v14 `cert`, **does not print**; `createSharedCloudFirestore` refuses `pedalion-edtech`; `projectId` `pacific-atlantic-sms`. `SHARED_FIREBASE_PROJECT_ID`.
4. Host trusted API; `handleSharedWorksheetsRequest(db, adminApp, request)`.
5. Backup + restore test + `migratePedalionWorksheets` backup + `git diff --check` + secret scan.

### Emulator verification actually run

```sh
node --test tests/shared-worksheets.test.mjs tests/worksheet-store.test.mjs
node --test tests/*.test.mjs
firebase emulators:exec --only auth,firestore --project pacific-atlantic-sms \
  'node --test tests/worksheet-firestore-rules.test.mjs'
```
In this repo emulator test was run against **`firestore.rules` using temporary emulator config + `FIREBASE_AUTH_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST`; `auth`, `firestore`, `singleProjectMode`; project `pacific-atlantic-sms`.** It passed scoped read + server-only + key + rendered + `correct` + no `class_id` + no secrets + no proto. **No cloud `projects list` alone proves rules + credentials + region + backups.** `firestore-debug.log` generated + restored.
Full local `node --test tests/*.test.mjs`, `npm run dist`, packaged `SMOKE=1`. Real printed render + QR scan + key match + answer sheet match + per-question + no key in printed student output + `SKORZ_SCAN`, `SKORZ_WORKSHEET`, `SKORZ_REVIEW`, `PEDALION_ASSESSMENT`, `PEDALION_WORKSHEET`, `CLASS_GLASSES_EXPORT`, `SHARED_WORKSHEET_ID` + `preflightCrossAppE2E`.

## Final local verification checkpoint (2026-12-08)

**357/357** tests passed, including Firestore emulator rules; full test + emulator run. `npm run dist` passed. Packaged `SMOKE=1` passed (rendered + IPC + screenshot + quit + dashboard + no key + no claimed real sync). `git diff --check` + cached `git diff --check` + secret scan + secret scan + no generated `firestore-debug.log` + no `answer_key` + no `answer_sheet` + no printed key + no `sync_error` key output + no `PASS`. Build `author is missed`, duplicate dependency references, npm deprecation warnings + npm vulnerabilities reported separately; not fixed without request; no `npm audit fix`.
`node scripts/cross-app-e2e-preflight.mjs` returned **`BLOCKED`, not `PASS`.** Missing verified `CLASS_GLASSES_EXPORT`, `PEDALION_ASSESSMENT`, `SHARED_WORKSHEET_ID`, `SKORZ_REVIEW`, `SKORZ_REVIEW.confirmed=true`, `SKORZ_REVIEW.question_results`, `SKORZ_SCAN`, `SKORZ_WORKSHEET`, shared `worksheet_id` match; checks `skorzStoredAnswerKey`, `skorzConfirmation`, `skorzPerQuestion`, `pedalionLinkedIds`, `pedalionExternalRefId`, `pedalionNotSyncPending`, shared matching `worksheet_id`, printed + rendered + key + sheet + QR + answer match + per-question + feedback + `sync_pending=false`. **No real artifacts produced; no real cloud `pacific-atlantic-sms` + Pedalion + Skorz + Class Glasses E2E; no Pedalion repo changes; no cloud writes; no merge + no pushed.**
**Cloud checks remain `BLOCKED`:** region + currently deployed rules + Firestore project config + Firebase Auth + `verifyIdToken` + chmod600 `serviceAccountPath` + trusted server + school scope + backup + restore + quota + `sync_outbox` + retry + replay + sandbox + cloud + actual printed + rendered + QR scan + key/sheet + per-question + `Skorz` + `Class Glasses` + `Pedalion` artifacts.
**Implementation corrections ledgered:** reuse `worksheets` + `question_results`, not contradictory `worksheet_keys` canonical + no other models; no invented external ids + keys + points + `worksheet_id` + `correct` + `answer` + `answer_sheet`; `Term 3` excluded; `gradeFromPercent`; no `class_id`; no silently overwriting + no duplicate + no key output + no secrets + no invented; original `main` + feature branch consolidation separate; no original checkout uncommitted touched.

## API contract

Versioned `/v1`. All auth `Authorization: Bearer <verified Firebase ID token>`; no token logging; responses `scrub`.
- `POST /v1/worksheets`
- `POST /v1/quizzes`
- `GET /v1/worksheets`
- `GET /v1/worksheets/{worksheet_id}`
- `PATCH /v1/worksheets/{worksheet_id}` explicit `version`, conflict + no-overwrite + protected key + printed + IDs + per-question + points + shared ids + `version` + `key_version`; safe patch `title`, `name`, `assessment_name`, `description`, `subject`, `subject_id`, `grade`, `grade_level`, `gradeLevel`, `topic`, `term`, `printed_pdf_url`, `answer_sheet_url`.
- `POST /v1/worksheets/{worksheet_id}/publish`
- `POST /v1/worksheets/{worksheet_id}/printed`
- `GET /v1/worksheets/{worksheet_id}/answer-key`
- `POST /v1/worksheets/{worksheet_id}/question-results`
- `GET /v1/worksheets/{worksheet_id}/question-results`
- `POST /v1/sync`
- `GET /v1/sync/status`
- **`sms:importPedalionWorksheet`, `sms:importPedalionQuiz`, `sms:importWorksheets`, `sms:importPedalionScore`, `sms:importSkorzScan`, `sms:importClassGlasses`, `sms:getAnalytics`, `sms:getQuestionMissStats`.**
`sms:importWorksheets` retained legacy `importPedalionWorksheets`. `sms:importPedalionScore`, `sms:importSkorzScan`, `sms:importClassGlasses`, `sms:getAnalytics`. `sms:importSkorzScan` confirmed + `__unreviewed__` blocked + per-question + `feedback` + `messages`. `sms:importPedalionScore` separate per-student result + `score_percent`, `points_scored`, `points_possible`, `percent`, `worksheet_id`, `external_ref_id`, `sync_pending`; no caller `letter`, `passed`, `level`.

## Events + outbox + scalability + retries + observability

`publishSharedWorksheetEvent` `createIfAbsent` no duplicate `event_id`. Event types `worksheet.created`, `worksheet.updated`, `worksheet.published`, `worksheet.printed`, `quiz.created`, `answer_key.ready`, `printed.ready`, `sync_failed`, `synced`. `processSharedWorksheetOutbox` verified `handler`, `sync_pending`, `sync_status`, `synced_at`, `sync_error`, `sync_version`, `retry_count`, `next_retry_at`, `client_request_id`, `request_id`, `synced`, `failed`, `duplicate`, `conflict`, `sync_pending`, `synced_at`, `sync_error`, retries + backoff + replay + reconcile + scrub; no silently lost + no duplicate + no key + no secrets. Live `onSnapshot`, trusted stream, event trigger + trusted worker; apps listen `worksheets`, `question_results`, `assessment_results`, `messages`, `sync_pending`.
**Firestore indexes:** `worksheet_id`, `printed_id`, `shared_worksheet_id`, `source_app`, `source_id`, `external_ref_id`, `school_id`, `teacher_id`, `class_id`, `student_id`, `pasms_user_id`, `subject_id`, `subject`, `grade`, `grade_level`, `term`, `assessment_type`, `kind`, `assessment_type`, `source_app`, `created_at`, `updated_at`, `version`, `key_version`, `sync_pending`, `sync_status`, `synced_at`, `external_ref_id`, `source_app`, `source_app + source_id`, `source_app + external_ref_id`, `school_id + teacher_id`, `school_id + class_id`, `worksheet_id + student_id`, `worksheet_id + question_id`, `worksheet_id + student_id + question_id`, `worksheet_id + source_app`, `assessment_name`, `assessment_type`.
Pagination + `limit` + `next_cursor` + filters + `kind`, `source_app`, `school_id`, `teacher_id`, `subject_id`, `grade`, `term`, `assessment_type`, `worksheet_id`, `term`, `assessmentName`. No full scans. No aggregate names + no sample + no invented + no empty-state fake + no PASMS empty state bypass. `synced`, `sync_pending`, `sync_status`, `sync_error`, `synced_at`, `sync_version`.

**Observability:** `audit`, `event_id`, `request_id`, `client_request_id`, `worksheet_id`, `external_ref_id`, `source_app`, `school_id`, `teacher_id`, `class_id`, `student_id`, `sync_pending`, `sync_status`, `sync_error`, `synced_at`, `retry_count`, `duplicate`, `conflict`, `skippedDuplicates`, `written`, `version`, `key_version`. No key + no secrets + no printed key + no rendered key + no student personal + no answer contents in logs + no answer key in `sync_error`.

## Results + PASMS + Skorz + Class Glasses + grading + analytics + feedback

- `gradeFromPercent(score_percent)` only PASMS `sms/grading.mjs`. Rounded 1dp; Fail `<70`, C `70-79`, B `80-89`, A `90-100`; `passed >=70`; `letter=level`; no bypass; no caller `letter`, `passed`, `level`, `grade`, `grading_scale`, `roundedPercent`. Score percent `points_scored / points_possible *100`, `points_scored >=0`, `points_possible >0`, `points_scored <= points_possible`, finite numeric no numeric-string, recompute `percent`, `score_percent`; partial credit only verified; `__unreviewed__`; `confirmed=true`; teacher review; no auto-confirm; `sync_pending` + `needs_review` instead of invented.
- Pedalion can emit `question_results` only verified + confirmed + per-question + `correct`, `points_awarded`, `points_possible`, `response`, `question_id`, `student_id`, `worksheet_id`, `subject_id`, `term`, `graded_by`, `graded_at`, `source_app`, `external_ref_id`, `class_id`, `teacher_id`, `school_id`, `pasms_user_id`. Skorz printed + scan output `source_app="skorz"`, matching `worksheet_id`, `answer_key`, `answer_sheet`, `question_ids`, `points_per_question`, `total_points`, key `answer|bubble`, `scanned_at`, `date_taken`, `external_ref_id`, `scan_id`, `key_version`, `feedback`. Pedalion per-student `source_app="pedalion"`, `assessment_name`, `assessment_type`, `subject`, `term`, `points_scored`, `points_possible`, `percent`, `score_percent`, `date_taken`, `external_ref_id`, `worksheet_id`, shared ids.
- Class Glasses `classes`, `students`, `records`, `summaries`, `worksheet_id`, `external_ref_id`, `source_app`, `pointsScored`, `pointsPossible`, `assessmentName`, `subject`, `term`, `classId`, `studentId`, `percent`, `score_percent`, per-student + per-class + per-subject + per-teacher + per-term + per-worksheet + per-question + rank + class average + school average + trends + no invented. **Term 1 + Term 2; Term 3 excluded**; `classGlassesFinalGrade`, accumulative report cards separate; `Grade4` not assumed; school + grade + subject + teacher + class + worksheet + source + `school_id`.
- Feedback `incorrect_items`, `corrections`, `feedback_note`, `Assignment feedback: <assessment_name>`, `to_student_id`, `to_pasms_user_id`, `student_id`, `subject`, `body`, `created_at`, `source_app`, `external_ref_id`, `worksheet_id`.
- No secrets + no payment + no fake grades + no `synced` if `sync_pending` + no `sync_pending` if key + sheet + QR + rendered + points + shared id + `worksheet_id` + `external_ref_id` + `school_id` + `teacher_id` + `class_id` + `pasms_user_id` + `student_id` + key/sheet match + printed match + confirmed scan + per-question + feedback + verified real E2E.
