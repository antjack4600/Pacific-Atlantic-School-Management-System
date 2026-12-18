# Stardom 2026-2027 worksheet data -> PASMS mapping

Analyzed from the real drop at `~/Desktop/2026-2027`:
- 274 Grading System workbooks, 274 Progress Report workbooks (per student)
- 42 zipped HTML progress pages, 1 .pptx, 1 .docx, 27 `.xlsx_` copies
- School: **Stardom School of Yangon** (Yangon), 16 classes, 274 students, 9 teachers

Legend: FITS = PASMS models it today; PARTIAL = some data maps, the rest is lost;
NO MODEL = PASMS has no place for it yet.

## Grading System workbook (per student)

| Workbook content | PASMS | Notes |
|---|---|---|
| School name (row 1 of every sheet) | FITS | `schools.name` |
| Student identity from the filename (`Name @ Nickname`) | FITS | `students.name` + nickname |
| Subject tabs (ELA, Math, Science, Social Studies, ART, Chinese, IT, Myanmar, Music, PE, Spanish, Language) | FITS | `grades.subject_id` |
| Assessment rows: title, type with weight (`Assessment & Exams ( 40% )`), term block (`TERM 1 ( 13.33% )`), points scored/given | FITS | importer extracts them; a grade record per subject/term can be computed from scored/given x weights |
| Grading Scales sheet (letter ranges per term) | PARTIAL | PASMS grades with its own `gradeFromPercent` (American scale, documented decision). The school's scale is not imported. |
| Average / Unit Contribution / Total Contribution columns | PARTIAL | cached formulas are often empty in real files; do not import them - compute instead |
| `Total` rows | PARTIAL | present in the template, missing in many student files |

## Progress Report workbook (per student)

| Content | PASMS | Notes |
|---|---|---|
| Student Name, Grade, Homeroom Teacher, School Year | FITS | `students`, `classes.grade_level`, `classes.homeroom_teacher` |
| Attendance totals (Total Days, Days Absent, Days Tardy, Days Leaves) | PARTIAL | PASMS stores per-day attendance records; the workbook only has term totals, so they cannot become records. No aggregate model exists. |
| Subject standards with S/P/E/NI/NA ratings per term | NO MODEL | PASMS grades are numeric percent + letter; there is no standards-based rubric model |
| Learning skills ratings (participation, collaboration, ...) | NO MODEL | no model |
| Class teacher comments per term | NO MODEL | no comments model |
| OUTCOMES sheet (5 learning outcomes + comments) | NO MODEL | no model |

## Other documents

| File | PASMS | Notes |
|---|---|---|
| `Web Page FILE/Progress/<Student>.zip` (HTML per subject) | NO MODEL | HTML copies of the progress report; only the student names are useful for cross-checking |
| `.pptx`, `.docx` | NO MODEL | school documents, not data |
| `.xlsx_` copies | FITS | same workbook content, parsed as xlsx |

## What this means for enrolling the first school

- **Ready now**: school, classes (grade + section), students, homeroom teachers, teacher names - 274 students / 16 classes / 9 teachers from this drop (verified dry-run).
- **Not in the drop at all**: parent/guardian accounts, email addresses, dates of birth, student IDs from the school.
- **After enrollment (data migration, not enrollment)**: per-subject/term grade percentages can be computed from the Grading System workbooks and loaded through the PASMS gradebook import.
- **Needs a product decision**: standards ratings, learning-skill ratings, teacher comments, attendance summaries - either add models to PASMS or leave them out and keep the school's workbooks as the source.
