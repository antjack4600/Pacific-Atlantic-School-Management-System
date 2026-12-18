# Enroll a school from its document drop

For a folder like `~/Desktop/2026-2027` (Stardom School of Yangon):

```
<Grade>/<Class>/Grading System/<Student>.xlsx
<Grade>/<Class>/Progress Report/<Student>.xlsx
<Grade>/<Class>/Web Page FILE/Progress/<Student>.zip     (HTML copies, ignored)
```

## 1. Collect a review model (read-only)

```bash
npm run collect-enrollment -- ~/Desktop/2026-2027 --out /path/to/review.json
```

- Parses every Grading System and Progress Report workbook (damaged workbooks are repaired in
  memory by stripping broken drawing parts; never aborts the school).
- `Grade 5 ( Amazon )` style folders become grade `Grade 5`, section `Amazon`.
- Prints a summary: school, totals, subjects, classes, issues by type.
- Writes the full model (names, classes, homeroom teachers, issues) to `--out` with mode 600.
- Issues to review: `progress_without_gradebook` (student has a progress report but no
  gradebook), `teacher_subject_unknown`, `unreadable_workbook` (only when unrepairable).

## 2. Review the model

Edit `review.json` if needed: fix names, drop students, set `subject_hint` for teachers,
set `homeroom_teacher` etc. Classes and students keep the same `class_id` slugs.

## 3. Dry run, then enroll

```bash
PASMS_ENROLL_PASSWORD='<school account password>' npm run enroll-from-review -- review.json --dry-run
PASMS_ENROLL_PASSWORD='<school account password>' npm run enroll-from-review -- review.json --data enrollment-local.json
```

- The password comes from the environment, is never printed and never stored by the script.
- The dry run uses an in-memory store and prints only counts (no one-time passwords).
- The real run prints the same summary; the generated person credentials are returned by
  `enrollSchool` to the caller (the app shows them once) - this script intentionally does not
  print them.
- Parents are not part of a Stardom-style drop; add them to the enrollment separately.

## Expected current result for `~/Desktop/2026-2027`

```
Stardom School of Yangon (Yangon) - username StardomSchoolofYangonYangon
9 teachers, 16 classes, 274 students, 283 accounts
issues: 31 progress_without_gradebook, 9 teacher_subject_unknown
```
