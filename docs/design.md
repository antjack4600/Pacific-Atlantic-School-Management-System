# School Management System — design doc (2026-11-28)

## Intent
Anthony's Pedalion Edtech (K-12 exam-prep platform) is expanding into a full **School Management System (SMS)** for real school use: attendance, parent communication, academic scores, grading, finance, teacher-to-teacher communication, and whatever else the school needs.

The SMS will later integrate with the Pedalion quiz platform (student quiz/homework scores automatically recorded into the grading system) and add a supplemental app where a teacher photographs/videos a student's assignment and the system records the grade automatically.

Delivery target: mobile app + website + downloadable desktop app (Linux/Windows/Mac). Start with the core; expand later. Grades must live in a spreadsheet compatible with Microsoft Excel, Google Sheets, and LibreOffice.

## Requirements (as stated by Anthony)
- Modules: student attendance; parent communication; academic scores; grading system; finance management; teacher-to-teacher communication; and everything else a school would need to function.
- Grading system: American scale — under 70% = failing; 70–79 = C; 80–89 = B; 90–100 = A.
- Pedalion → SMS: automatically record Pedalion student work scores into the grading system.
- Supplemental app: teacher takes picture(s)/video(s) of student assignment(s) → uploads → system records grade automatically.
- Platforms: mobile app, website, downloadable app (Linux/Windows/Mac).
- Phase 1 = core; later phases = integration, AI grading, packaging, deploy.
- Gradebook: spreadsheet-compatible (Excel / Google Sheets / LibreOffice).

## Decisions (Anthony)
- Adopt **Approach A** (phased greenfield on the proven stack) — approved 2026-11-28.

## My calls (builder)
- **Approach A chosen:** phased greenfield on the stack already proven in this repo — Firebase backend (repo already on Firebase), React web + Capacitor mobile (`android/` + `capacitor.config.ts` already exist), Electron desktop later; backend-for-Firebase decisions deferred to plan phase.
- **Phase 1 (core build):** student roster; attendance tracking; score entry + American grading scale (<70 fail / 70–79 C / 80–89 B / 90–100 A); teacher/staff/student/parent portals (web-first).
- **Phase 2:** parent communication, teacher↔teacher communication, finance management.
- **Phase 3:** Pedalion quiz-score → gradebook integration.
- **Phase 4:** AI photo/video assignment grading (supplemental app).
- **Phase 5:** mobile app completion, desktop (Electron) packaging, deployment.

## Approaches considered
- **A (picked):** phased greenfield on the existing stack. Reuses proven Firebase/React/Capacitor patterns; keeps the later Pedalion integration path cleanest; mobile shell already scaffolded.
- **B (rejected for now):** clean-slate custom backend (Node/Postgres etc.) + React Native/Expo + Next.js + Electron/Tauri. More control, slower start.
- **C (rejected):** existing school-SMS platform or no-code builder. Rejected because the custom grading scale + Pedalion auto-grading integration are core to the product.

## Competitor findings (2026-11-28 study — expanded)
- **LAVSMS** (`4jean/lav_sms`): Laravel 8 / PHP / MIT; 7 roles (Super Admin, Admin, Librarian, Accountant, Teacher, Student, Parent); marksheet + print marksheet + tabulation sheet print-first-class; noticeboard/calendar, librarian/accountant modules marked WIP.
- **School Management Gateway** (`schoolmanagementgateway.com`, Softstar Technology): Laravel/SMP; 4 roles (Mgmt/Admin, Teacher, Guardian); live dashboard + powerful reports, fees/scheduled collection, exam/assessment, leave/roll-call, timetable, parent-teacher comm; deployed to 70+ schools / 21 cities. Website ✅ retrieved.
- **Skooly** (`Meleksebri/school-management-system`): MERN + Socket.io chat + TensorFlow.js COCO-SSD AI (person detection on profile pics); 3 roles (admin/teacher/student); homework-as-quiz (4 options); exams, grades, attendance, fees, library. Live demo on Heroku.
- **Django School Management** (`TareqMonwer/Django-School-Management`): Django + Bootstrap 4 + JS; PostgreSQL + Redis/Celery; payments, e-admissions, counseling dashboard w/ PDF reports, departments/subjects/teachers/sessions/semesters, subject CSV import, attendance, exams.
- **JusticeEli/SchoolManagement**: Kotlin Android + Firebase (+Hilt, coroutines); teachers manage Attendance, Student, Teacher, Parent records; Play Store app (`com.justice.schoolmanagement`). Small (~3★); created 2020, pushed 2023, updated 2024.
- **Mr-Irtaza/School-Management-System-Flutter-App**: Flutter (incl. FlutterFlow) + Firebase Auth + Google Sign-In (MIT, 16★, Dart, created Feb 2025); features: Dashboard, Attendance, Student, Teacher, Parent, Library; attendance mgmt for all classes, student info mgmt, teacher/staff records.
- **Archieva** (`archieva.com`): ✅ retrieved via browser (was unreachable via fetch/web tools). "Daycare Management Software for Childcare Centers" — features: Photos & Daily Updates (share classroom photos/daily updates with parents), Meal Planning & Inventory (plan meals, track supplies), Activities & Learning (log activities/arts/milestones), Events & RSVP (plan events, guardians RSVP one-click), Parent Communication (messages/announcements), Staff & Team Management (roles/schedules/permissions). CTAs: Free Demo, Learn More; contact: support@archieva.com; © 2026.

## What they have in common
- Web-first; multi-role portals (admin/teacher/student/parent/guardian; some add librarian/accountant).
- Overlapping module set: attendance, exams/assessment, marks/grades, marksheet, fees, library, timetable, noticeboard, parent visibility, dashboards.
- Marksheet / print / PDF reporting is flagship in several.
- Open-source, self-hostable.

## How we can improve (our differentiation)
1. Pedalion quiz-engine → gradebook auto-grading (unique).
2. AI photo/video assignment grading (supplemental app) (unique in intent).
3. American grading scale (fail <70; C 70–79; B 80–89; A 90–100).
4. Spreadsheet-native gradebook (Excel/Google Sheets/LibreOffice).
5. Teacher↔teacher communication.
- Multi-platform delivery: mobile + web + downloadable desktop (Linux/Windows/Mac) — mostly absent in studied set; recent entrants (JusticeEli Kotlin Android, Mr-Irtaza Flutter) are management-only, not AI/quiz-integrated.

## Audit summary — what the competitor code implies our code should look like
- **Grading:** all audited systems converge on: per-student marks/exam records + configurable grade boundaries (fail/fail thresholds/letter bands); final = aggregate of term/subject/exam totals; access control (own/child only) + exam lock/PIN.
- **Exams/homework:** teacher-authored exams (totalMark) + MCQ homework (options + correct); marks submitted per exam; tabulation/print views.
- **Attendance:** teacher-entered (register/attendance modules); parent visibility patterns.
- **Reports:** marksheet/tabulation/print/PDF — flagged as flagship; schools live on printed reports.
- **Auth/roles:** multi-role portals (admin/teacher/student/parent; some librarian/accountant).

## Grading deep-dive (Google Drive, 2026-11-28 — read-only)
- **Grading System** files (per teacher/student spreadsheets; e.g., G7 Grading System: per-student sheets + "Grading System Template.xlsx"): letter grades **A+ → F** with bands — A+ (90-100), A (80-89), B+ (75-79), B (70-74), C+ (65-69), C (60-64), D+ (55-59), D (50-54), E (40-49), F (<40); columns "For whole year / Term 1 / Term 2 / Term 3" with mark ranges (e.g., A+ 90-100 whole year, term ranges 30-34 etc.). School: "Stardom School of Yangon".
- **Progress Report** files (per-student sheets + "Progress Report Template.xlsx"): attendance (Student Name, Semester, Term-1/2/3, Grade, Total Days, Homeroom Teacher, Days Absent/Tardy/Leaves; threshold 70), Assessment Values (Secured/S, Progressing/P, Emerging/E, Need more improvement/NI, Not assessed/NA), subject standards (ELA: Foundational Skills → Phonics/Fluency/Reading/Vocabulary..., Writing, etc.), Strengths/Challenges/Next Steps, per-term columns.
- **Discrepancy:** school's existing letter scale (A+..F, fail <40) vs. user's required American scale (fail <70, C 70-79, B 80-89, A 90-100) — "our system will be slightly different."

## Touch points / technical direction (for the plan)
- Gradebook: per student × subject/exam/assignment; American scale mapping from raw percentage.
- Spreadsheet: XLSX + CSV export; Google Sheets API later.
- Pedalion integration: consume quiz/challenge scores via existing scoring path.
- AI grading: media upload (photo/video) + grade capture flow.

## Non-goals / anti-goals
- No AI grading in Phase 1; no Pedalion integration in Phase 1 (score ingestion design only).
- No full finance implementation in Phase 1 (core first).
- Anti-goal: any grade path that bypasses the single American-scale authority.

## School data sources (Google Drive, 2026-11-28 study — read-only)
- **STARDOM 2026/27 AY LESSON PLAN FORUM** (`1hkwONGi-Mx2e-FKkcszdCGk75b2PsHO3`, starred, owner anthony): 44 items — teacher folders (e.g., "Tr Tony(G4-ELA)", "Tr Pyi (AC26-27)", "Tr Alice (Chinese)", "Tr Mnin - Social Studies", …) plus docs: lesson planning templates (Aug 24-28, Week 3 JUNE 16-20, Week Jun 29 - Jul 3, PLANNING FOR Jan 20), planning submission instructions/guidelines, meeting schedule (.xlsx), Visual Art Lesson Plan (.xlsx), FB posts (apr–may .pptx), Science Lesson Plan KG, class meeting template, ELA G1 July 13–17, etc. Owners include anthony + teachers.
- **26-27 AY (Progress & Grading Report)** (`1VUp09CHoSODnYJ_wnmaYWIJ3dy9mo65l`) → child `2026-2027` (`1GLDafkJ25fiFOnlh6NsAFuXKjmX9Jpu6`) → children: "American High School", "Grade 7 (Oracle)", "Grade 6 (Tesla)", "Grade 5 (Amazon)", "Grade 4", "Grade 3", "Grade 2", "Grade 1", "KG" — i.e., grade-level folders.
- **G4 (ELA)** (`1pYZVXW3cZ551rFFRrDXIfluCp1OHfsUG`) → children: "Selection Test", "Unit Assessment", "Teacher's Edition", "Literature Anthology", "Annotated Teacher's Edition".

## Verification
- To be defined in implementation plan; local serve + browser exercise of core portals; grade math tests; spreadsheet export checks.

## Open items for builder (to settle in plan)
- Exact phase-1 module list.
- Auth model (school staff vs parents vs students).
- DB/grade record shape.
