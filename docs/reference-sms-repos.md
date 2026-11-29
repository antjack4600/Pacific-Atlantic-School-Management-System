# Reference school-management repos (inspected 2026-11-29)

**Purpose:** inform Pacific Atlantic School Management System. **Not connected to Pedalion.** Referencing patterns; not copying code. **Pedalion integration (Pedalion quiz scores → gradebook) is separate, optional, later, with explicit permission.** My app name is **Pacific Atlantic School Management System**; my app already implements the American scale below; reference scales are NOT adopted.

Reference repos (cloned to `/tmp/opencode/refs/`, not into this project). User granted download permission.

## 1. TareqMonwer/Django-School-Management
- **URL:** https://github.com/TareqMonwer/Django-School-Management
- **Stack:** Django + Bootstrap + **PostgreSQL + Redis/Celery**; Docker; prometheus.
- **Modules:** students, teachers, **academics** (Subject, Semester, Department), **result**, **payments**, e-admissions, counseling dashboard (PDF reports).
- **Result model (result/models.py):** `Exam` (`exam_name` mid-term/final `m/f`, `exam_date`); `Result` → `student`(FK CASCADE) + `semester` + `subject` + `exam`(null) + `practical_marks` + `theory_marks` + `total_marks`; **total = practical + theory**, or practical-only, or theory-only. `related_name='results'`.
- **Useful patterns:** per-student results per subject/semester/exam; split practical/theory; totals computed; **subject CSV import**; printed/PDF tabulation.
- **Roles:** staff/student (+ teachers app); designations.

## 2. 4jean/lav_sms (LAVSMS)
- **URL:** https://github.com/4jean/lav_sms
- **License:** **MIT** (Copyright Chinedu Okemiri); includes `SECURITY.md` (report vulns; note WIP: Noticeboard/Calendar, Librarian/Accountant, Library resources). Safer reference for sellable work. 
- **Stack:** Laravel 8 / PHP; **7 roles** (Super Admin, Admin, Librarian, Accountant, Teacher, Student, Parent); repositories pattern; `UserType`.
- **Models (app/Models):** User; StudentRecord; StaffRecord; Teacher(StaffRecord); **MyClass**; **Section**; **Subject**; **Exam**; **ExamRecord**; **Mark**; **Grade**; Promotion; **Pin** (exam lock/PIN); TimeSlot; TimeTable(+Record); Book(+Request); **Payment**(+Record); Receipt; ClassType; Setting; Skill; etc.
- **Mark (marks):** `t1,t2,t3,t4, tca, exm, tex1,tex2,tex3, sub_pos, cum, cum_ave, grade_id, year, exam_id, subject_id, my_class_id, student_id, section_id`. 
- **Grade (CONFIGURABLE boundaries):** `name, class_type_id, mark_from, mark_to, remark`; **defaults A 70–100 Excellent, B 60–69 Very Good, C 50–59 Good, D 45–49 Pass, E 40–44 Poor, F 0–39 Fail.** *(LAVSMS scale ≠ my American requirement.)* 
- **Flagship:** **marksheet + print marksheet + tabulation sheet**; noticeboard/calendar; fee/payment; library; exam PIN.
- **Role:** `role` column.

## 3. JusticeEli/SchoolManagement
- **URL:** https://github.com/JusticeEli/SchoolManagement
- **License:** (no license file noted in quick inspect — check before reusing code.)
- **Stack:** **Kotlin Android + Firebase Auth + Cloud Firestore + Firebase Storage + Firebase ML + Dagger Hilt + coroutines**; navigation/layouts; Play Store (`com.justice.schoolmanagement`).
- **Domain (README):** teachers, parents, students, classes, subjects, results; teachers update marks remotely; contact parents; realtime video calls + chats; attendance/register; blog.
- **Firestore collections (examples):** `StudentsMarks`, `Students`, register, `likes`, etc.
- **Useful patterns for my Electron app:** same **Firebase** backend direction; multi-role; attendance register; results.

## Common patterns across inspected repos
- Web/mobile **multi-role portals** (admin/super-admin; teacher; student; parent/guardian; +librarian/accountant).
- Overlap: **attendance/register**, **exams/assessment**, **marks/grades**, **marksheet/tabulation/print/PDF**, **subjects/classes/sections/semesters/terms**, **fees/payments**, **library**, **timetable**, **noticeboard**, **parent visibility**, **dashboards**.
- **Marksheet/tabulation print/PDF flagship.**
- Grading: **per-student marks per subject/exam + totals + aggregation**; **configurable boundaries** (LAVSMS); split practical/theory (Django); **exam PIN/lock**; **teacher-authored exams + total marks + submitted marks**; access control own/child.
- Distinct reference scales noted (LAVSMS 70/60/50/45/40/F vs my American).

## What Pacific Atlantic School Management System already does differently
- **Electron sellable app + separate website**, **local-first**, **secure** (contextIsolation, no nodeIntegration, sandbox, CSP, no secrets, read-only data, no network, no remote content), **offline**. 
- **American grading authority** (fail <70; C 70–79; B 80–89; A 90–100; round 1dp; passed≥70; single source; no bypass; denormalized re-validation; no `class_id`; ruled shapes; per-class teacher scoping; admin full; server-authoritative trusted callable + `/grades` server-only recommended; read re-validation). 
- **Not Pedalion.** Optional **Pedalion → gradebook** later with permission. **AI photo/video grading** later. **Spreadsheet-compatible gradebook; XLSX+CSV export** (planned). Phase-1 core first.
