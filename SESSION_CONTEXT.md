# Pacific Atlantic School Management System — SESSION CONTEXT (2026-11-29)

Durable checkpoint. Chat isn't durable; this + claude-mem + git are. **Includes all chat info relevant to building this project.**

## Identity & separation (explicit user corrections — honor)
- App name: **Pacific Atlantic School Management System**. 
- **NOT a Pedalion product.** **Pedalion Edtech is a completely separate project.** **Nothing from this project is connected to Pedalion until user explicitly grants permission.** No Pedalion assets/names reused; my `PedalionSms*` globals renamed `Pasms*`. 
- **Pedalion integration optional & later.** Pedalion quiz scores → gradebook allowed but optional; requires permission. (Do NOT rely on prior session's "Phase 3 Pedalion integration" assumption.) 
- **Separate project + separate website.** (User's working dir `/home/anthony/Desktop/Edtech Products` contains Pedalion + Kite; my project is its own repo + site.) 
- User does NOT want inspection-only; **the Electron app IS the project** (centerpiece, sellable).
- User is providing a logo; **do not invent** — user logo used.

## Platform & app
- **Electron** (v45.5.0 installed; electron-builder) — **chosen because long-term goal is to SELL**. (Not my earlier no-Electron suggestion.) 
- **Sellable**; license **`UNLICENSED`** currently + no LICENSE file; user owns app + own product; **not legal advice; check deps + bundled content + third-party/book licenses before selling**. 
- **Separate website** in `website/`. 
- **Clickable on Desktop**: `Pacific Atlantic School Management System.desktop`. 

## On-disk project (separate git repo)
`/home/anthony/Desktop/Pacific Atlantic School Management System/`
- **GitHub:** `https://github.com/antjack4600/Pacific-Atlantic-School-Management-System` (**private**, main; `gh` antjack4600; **no secrets**; nothing pushed to Pedalion). (User also has a pending "save to github" for other projects; NOT pushed elsewhere.) 
- `app/electron/` main.mjs + preload.cjs + renderer.html + renderer.js + style.css; `app/local-firestore.mjs`; `assets/logo.svg` (+`icon.png`); `website/`; `sms/`; `tests/`; `firestore.rules`; `docs/`.
- Earlier my SMS Phase-1 also exists in Pedalion repo `/home/anthony/Desktop/Edtech Products/sms/`; **untouched; not connected**; copied clean here.

## Core product (from my design + this chat)
- School management: roster/students, teachers, classes, **attendance** (present/absent/tardy/leave), academic scores + grading, **gradebook**, parent/student/teacher portals (Phase 1 web-first), parent communication + teacher↔teacher + finance (later phases), **not Pedalion**. 
- **American grading authority** `sms/grading.mjs` `gradeFromPercent` + `aggregatePercent`: **fail <70; C 70–79; B 80–89; A 90–100; round to 1dp before band; passed=rounded≥70; letter=level; F failing band; 0–100 finite; no path bypasses; denormalized re-checked.** 
- **Phase-1 Firestore shapes + rules** (`sms/sms-types.mjs`, `firestore.rules`, separate Firebase project needed; NOT emulator-verified): top-level `/users`(role admin/teacher/student/parent), `/classes`(class_id,name,subject_id,teacher_id,grade_level?,room?,student_ids?; teacher_id; roster; **no pilot/sample; full core**; admin full; per-class teacher scoping; array-present-strict roster; no-roster Phase-1 gap), `/subjects`, `/attendance`, `/grades`. 
- **Ruled grade shape; NO `class_id`:** `{student_id, teacher_id?, subject_id?, score_percent, letter, passed, level, term?, graded_by, graded_at}`; denormalized via `gradeFromPercent`; `isValidGrade`. 
- **`submitGrade`/`getGrades`** `sms/sms-store.mjs` + `sms/sms-api.mjs` + `website-sms-grades.js`; **caller letter/passed/level ignored; can't claim other teacher; per-class + roster; admin; role-scoped reads; newest-first; `isValidGrade` read re-validation; `SmsError`.** 
- **`window.sms`** Electron IPC (snapshot/createClass/createStudent/createTeacher/updateRoster/submitGrade/getGrades); **local-first** `LocalFirestore` JSON; **no client auth forwarded**. 

## My Electron app — what's built + state
- name/productName Pacific Atlantic SMS; `desktopName`; appId `com.pacificatlantic.sms`. 
- **Security:** contextIsolation ON, nodeIntegration OFF, **sandbox**, webSecurity, CSP `default-src 'self'; connect-src 'none'; object-src 'none'`, no remote content, `will-navigate` block, `setWindowOpenHandler` deny, permission requests denied, **no secrets**, preload minimal contextBridge, safe errors, main validates inputs, **no Pedalion**. 
- **UX/attractive (applied):** `web-design-guidelines` WCAG2.2 AA; semantic HTML, skip-link, `aria-current`, `aria-live`, `role`, visible `:focus-visible`, labels, `aria-hidden`, alt, caption; contrast; keyboard; reduced-motion; `prefers-contrast`; dark mode; responsive; touch ≥44px; consistent tokens; **logo brand navy #102D55/#071C3B + gold #C9A227 + blue**; hover micro-animations; no slop. (`modern-web-guidance` consulted; no template copying.) 
- **Packaged:** `electron-builder` → `release/...AppImage` + `release/linux-unpacked/...` binary; **AppImage needs FUSE (`libfuse2`)**; I verified **`linux-unpacked` binary runs** (SMOKE). 
- **Separate website** `website/index.html`. 
- **TDD:** `node --test` **79/79** + my SMS backend tests; **RED→GREEN**; real verified checks; no false claims. (my model can't view images; verified via DOM + no console errors + tests, not pixels.) 

## Skills
- Used this session: **superpowers brainstorming, test-driven-development, subagent-driven-development, modern-web-guidance, webapp-testing, web-design-guidlines/web-design-guidelines, taste-skill**. 
- **All installed skills available** (`skill`, bare ids); nothing hidden; Pedalion/SEAblings-specific + many others. **No `electron` skill** (not in list). User granted **permission to install anything incl GitHub skills**. 
- (`sms` skill = SMS/MMS/WhatsApp marketing, NOT school management.) 

## Textbook knowledge (read notes first; don't re-read Done/Skimmed unless asked)
- `~/.config/opencode/BOOK_NOTES_CODING_BOOKS.md` + project copy synced; `~/Desktop/Coding and Math Books/` reference; applied architecture/quality/security/design notes. 
- **Science today:** Physics1 + Chemistry1 done; Biology1 OCR pending. (Optional for SMS content.) 
- **Licenses noted:** CK-12 CC-NC-SA, FHSST GFDL, Wikibooks... don't ship textbook text in sellable product without checking. 

## Reference school-management repos (inspected; separate; not cloned into project; NOT Pedalion)
`docs/reference-sms-repos.md`. Cloned to `/tmp/opencode/refs/`. **TareqMonwer/Django-School-Management**, **4jean/lav_sms (MIT + SECURITY.md; 7 roles; marksheet; configurable grades; exam PIN; Mark/Exam/ExamRecord; practical+theory+total; fees; library; semesters; subject CSV; PDF; noticeboard; 2026 LAVSMS scale 70/60/50/45/40/F NOT adopted)**, **JusticeEli/SchoolManagement (Kotlin+Firebase Auth+Firestore+Storage+ML+Hilt; teachers/parents/students/classes/subjects/results; marks; attendance; parents; chat/video; `StudentsMarks`; no license noted)**. **Not connecting Pedalion.** 
- Reference grading patterns noted but NOT adopting other scales. 

## Known caveats / not done
- No real Firebase project wired; `/grades` **server-only + trusted Firebase callable** recommended; not emulator-verified; standalone `firestore.rules` needs separate Firebase. 
- **Parent/student/teacher PORTALS IMPLEMENTED** (`app/portals.mjs` role-scoped read-only; teacher can grade; `sms:getPortal`; `sms:createParent`; tested). **XLSX + CSV gradebook export IMPLEMENTED** (`app/gradebook-export.mjs`, ExcelJS; flat-scalar; `sms:exportGradebook`; `node --test` verified XLSX `PK` buffer + CSV; spreadsheet-compatible Excel/Google Sheets/LibreOffice). 
- Task 4-6 SMS backlog in my earlier Pedalion-scoped SMS plan are SEPARATE; this app is its own project. 
- finding-3-clause-2 parked; finding-1/2 residuals (from my SMS backend re-review); `isValidClass` minor; `Pasms*` rename done in THIS repo. 
- No push to Pedalion; no secrets; no legal guarantee. 

## Model limitation
- My model **cannot view images**; app verified via tests + rendered-DOM + no console errors + packaged-run smoke, not screenshots. Recommend a visual check by you.
