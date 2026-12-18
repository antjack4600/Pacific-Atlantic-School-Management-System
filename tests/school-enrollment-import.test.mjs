import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {
  parseStudentNameFromFilename,
  parseGradebookWorkbook,
  parseProgressReportWorkbook,
  parseTeacherFolderName,
  collectSchoolEnrollment,
  assignStudentIds,
  configureWorkbookLibrary,
} from '../app/school-enrollment-import.mjs';

// The importer runs in Node and in the browser: the workbook library is injected.
configureWorkbookLibrary(ExcelJS);

const SCHOOL = 'Stardom School of Yangon';

async function gradebookBuffer() {
  const wb = new ExcelJS.Workbook();
  const gs = wb.addWorksheet('Grading Scales');
  gs.addRow([null, null, SCHOOL, SCHOOL, SCHOOL]);
  gs.addRow(['Letter Grade', 'For whole year', 'Term 1', 'Term 2', 'Term 3']);
  const ela = wb.addWorksheet('ELA');
  ela.addRow([null, null, SCHOOL, SCHOOL, SCHOOL]);
  ela.addRow(['Subject', 'Type', 'Title', 'Points', 'Points']);
  ela.addRow(['ELA', 'Assessment & Exams ( 40% )', 'TERM 1 ( 13.33% )', 'TERM 1', 'TERM 1']);
  ela.addRow(['ELA', 'Assessment & Exams ( 40% )', 'Unit - 1 Test', 10, 10]);
  ela.addRow(['ELA', 'Assessment & Exams ( 40% )', 'Unit - 2 Test', '8', '10']);
  ela.addRow(['ELA', 'Homework ( 20% )', 'TERM 2 ( 6.66% )', 'TERM 2', 'TERM 2']);
  ela.addRow(['ELA', 'Homework ( 20% )', 'Essay', 5, 5]);
  const math = wb.addWorksheet('Math ');
  math.addRow([null, null, SCHOOL, SCHOOL, SCHOOL]);
  math.addRow(['Math', 'Assessment & Exams', 'TERM 1', 'TERM 1', 'TERM 1']);
  math.addRow(['Math', 'Assessment & Exams', 'Quiz 1', 20, 20]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function progressBuffer() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('ELA');
  ws.addRow([null, SCHOOL, SCHOOL, SCHOOL, SCHOOL]);
  ws.addRow([null, 'Progress Report', 'Progress Report', 'Progress Report', 'Progress Report']);
  ws.addRow([]);
  ws.addRow([null, '', null, 'Attendance', 'Attendance']);
  ws.addRow(['Student Name', 'Aung Min', 'Semester', 'Term-1', 'Term-2', 'Term-3']);
  ws.addRow(['Grade', 'Grade 1', 'Total Days', '70', '-', '-']);
  ws.addRow(['Homeroom Teacher', 'Tr. Thuzar', 'Days Absent', '2', '-', '-']);
  ws.addRow(['School Year - Semester', '2026-2027', 'Days Tardy', '1', '-', '-']);
  ws.addRow([null, null, 'Days Leaves', '0', '-', '-']);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---- seam: parseStudentNameFromFilename ----

test('student identity comes from the filename, splitting nicknames', () => {
  assert.deepEqual(parseStudentNameFromFilename('Aung Min.xlsx'), { full_name: 'Aung Min', nickname: '' });
  assert.deepEqual(parseStudentNameFromFilename('Akkayar Khit Oo @ Google.xlsx'), { full_name: 'Akkayar Khit Oo', nickname: 'Google' });
  assert.deepEqual(parseStudentNameFromFilename('Jules Grace Lin @ Lia.xlsx'), { full_name: 'Jules Grace Lin', nickname: 'Lia' });
  assert.deepEqual(parseStudentNameFromFilename(' Wai Lin Tun .xlsx'), { full_name: 'Wai Lin Tun', nickname: '' });
});

// ---- seam: parseGradebookWorkbook ----

test('gradebook workbook: school name, subject tabs and assessment rows with terms', async () => {
  const buf = await gradebookBuffer();
  const out = await parseGradebookWorkbook(buf, { filename: 'Aung Min.xlsx' });
  assert.equal(out.student_name, 'Aung Min');
  assert.equal(out.school_name, SCHOOL);
  assert.deepEqual(Object.keys(out.subjects).sort(), ['ELA', 'Math']);
  assert.equal(out.subjects.ELA.assessments.length, 3);
  assert.deepEqual(out.subjects.ELA.assessments[0], { type: 'Assessment & Exams ( 40% )', title: 'Unit - 1 Test', term: 1, scored: 10, given: 10 });
  assert.deepEqual(out.subjects.ELA.assessments[1], { type: 'Assessment & Exams ( 40% )', title: 'Unit - 2 Test', term: 1, scored: 8, given: 10 });
  assert.deepEqual(out.subjects.ELA.assessments[2], { type: 'Homework ( 20% )', title: 'Essay', term: 2, scored: 5, given: 5 });
  assert.deepEqual(out.subjects.Math.assessments, [{ type: 'Assessment & Exams', title: 'Quiz 1', term: 1, scored: 20, given: 20 }]);
});

// ---- seam: parseProgressReportWorkbook ----

test('progress report: student name, grade, homeroom teacher, year and attendance', async () => {
  const buf = await progressBuffer();
  const out = await parseProgressReportWorkbook(buf);
  assert.equal(out.student_name, 'Aung Min');
  assert.equal(out.grade, 'Grade 1');
  assert.equal(out.homeroom_teacher, 'Tr. Thuzar');
  assert.equal(out.school_year, '2026-2027');
  assert.deepEqual(out.attendance, { total_days: '70', days_absent: '2', days_tardy: '1', days_leaves: '0' });
});

// ---- seam: parseTeacherFolderName ----

test('teacher folder names: name, subject hints, former staff', () => {
  assert.deepEqual(parseTeacherFolderName('Tr. Alice (Chinese)'), { name: 'Alice', subject_hint: 'Chinese', former: false });
  assert.deepEqual(parseTeacherFolderName('Tr.Hnin - Math'), { name: 'Hnin', subject_hint: 'Math', former: false });
  assert.deepEqual(parseTeacherFolderName('Tr Emma'), { name: 'Emma', subject_hint: '', former: false });
  assert.deepEqual(parseTeacherFolderName('Tr. Kyaw(Former Tr)'), { name: 'Kyaw', subject_hint: '', former: true });
  assert.deepEqual(parseTeacherFolderName('Tr. Manny(Former Tr)'), { name: 'Manny', subject_hint: '', former: true });
  assert.equal(parseTeacherFolderName('random folder'), null);
});

// ---- seam: collectSchoolEnrollment ----

test('collectSchoolEnrollment infers school, classes, students, teachers and totals from a file tree', async () => {
  const gb = await gradebookBuffer();
  const pr = await progressBuffer();
  const out = await collectSchoolEnrollment({
    gradebookFiles: [
      { path: 'Grade 1/Kangaroo/Grading System/Aung Min.xlsx', buffer: gb },
      { path: 'Grade 1/Kangaroo/Grading System/Shine Htal War.xlsx', buffer: gb },
      { path: 'KG/Panda/Grading System/Amara Nyein Myat.xlsx', buffer: gb },
    ],
    progressFiles: [{ path: 'Grade 1/Kangaroo/Progress Report/Aung Min.xlsx', buffer: pr }],
    teacherFolderNames: ['Tr. Thuzar(G1- Math)', 'Tr. Alice (Chinese)', 'Tr. Kyaw(Former Tr)'],
  });
  assert.equal(out.school.name, SCHOOL);
  assert.equal(out.totals.students, 3);
  assert.equal(out.totals.classes, 2);
  const g1 = out.classes.find((c) => c.name === 'Grade 1 Kangaroo');
  assert.ok(g1);
  assert.equal(g1.student_ids.length, 2);
  assert.equal(g1.homeroom_teacher, 'Thuzar');
  const kg = out.classes.find((c) => c.name === 'KG Panda');
  assert.ok(kg);
  const student = out.students.find((s) => s.name === 'Aung Min');
  assert.equal(student.grade, 'Grade 1');
  assert.equal(student.section, 'Kangaroo');
  const thuzar = out.teachers.find((t) => t.name === 'Thuzar');
  assert.equal(thuzar.subject_hint, 'Math');
  assert.ok(out.subjects.includes('ELA'));
  const former = out.teachers.find((t) => t.name === 'Kyaw');
  assert.equal(former.former, true);
  assert.equal(out.teachers.filter((t) => t.name === 'Thuzar').length, 1, 'duplicate teacher merged');
});

// ---- seam: assignStudentIds ----

test('assignStudentIds assigns deterministic ids only when missing', () => {
  const students = [{ name: 'A' }, { name: 'B', student_id: 'EXIST-9' }, { name: 'C' }];
  const out = assignStudentIds(students, { prefix: 'STU', existing: ['STU-0001'] });
  assert.equal(out[0].student_id, 'STU-0002');
  assert.equal(out[1].student_id, 'EXIST-9');
  assert.equal(out[2].student_id, 'STU-0003');
  assert.equal(new Set(out.map((s) => s.student_id)).size, 3);
});

test('teacher folder names: school-year markers are not subjects; duplicates flagged for review', async () => {
  assert.deepEqual(parseTeacherFolderName('Tr Pyi (AC26-27)'), { name: 'Pyi', subject_hint: '', former: false });
  const out = await collectSchoolEnrollment({ teacherFolderNames: ['Tr.Hnin - Math', 'Tr.Hnin - Social Studies'] });
  const hnin = out.teachers.filter((t) => t.name === 'Hnin');
  assert.equal(hnin.length, 1);
  assert.deepEqual(hnin[0].subject_hints.sort(), ['Math', 'Social Studies']);
  assert.ok(out.issues.some((i) => i.type === 'teacher_duplicate_name' && i.name === 'Hnin'));
});

test('workbook library injection rejects incompatible libraries', () => {
  assert.throws(() => configureWorkbookLibrary({}), /workbook/i);
  assert.throws(() => configureWorkbookLibrary(null), /workbook/i);
});

test('flat files without folder structure are unassigned, not named after the file', async () => {
  const out = await collectSchoolEnrollment({ gradebookFiles: [{ path: 'Aung Min.xlsx', buffer: await gradebookBuffer() }] });
  assert.equal(out.students[0].grade, '');
  assert.equal(out.classes.length, 1);
  assert.equal(out.classes[0].name, 'Unassigned');
});

test('progress report matches its gradebook by filename even when Student Name is blank', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('ELA');
  ws.addRow([null, SCHOOL, SCHOOL, SCHOOL, SCHOOL]);
  ws.addRow(['Student Name', '', 'Semester', 'Term-1']);
  ws.addRow(['Grade', 'Grade 1', 'Total Days', '70']);
  ws.addRow(['Homeroom Teacher', 'Tr. Thuzar', 'Days Absent', '2']);
  const blankName = Buffer.from(await wb.xlsx.writeBuffer());
  const out = await collectSchoolEnrollment({
    gradebookFiles: [{ path: 'Grade 1/Kangaroo/Grading System/Aung Min.xlsx', buffer: await gradebookBuffer() }],
    progressFiles: [{ path: 'Grade 1/Kangaroo/Progress Report/Aung Min.xlsx', buffer: blankName }],
  });
  assert.equal(out.students[0].homeroom_teacher, 'Tr. Thuzar');
  assert.equal(out.issues.filter((i) => i.type === 'progress_without_gradebook').length, 0);
});

test('filename identity strips multi-part extensions like .gsheet.xlsx', () => {
  assert.deepEqual(parseStudentNameFromFilename('Abraham Thxasoe.gsheet.xlsx'), { full_name: 'Abraham Thxasoe', nickname: '' });
});

test('progress matching ignores case and spacing differences in names', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('ELA');
  ws.addRow([null, SCHOOL]);
  ws.addRow(['Student Name', 'Wai lin Tun']);
  ws.addRow(['Homeroom Teacher', 'Tr. Thuzar']);
  const pr = Buffer.from(await wb.xlsx.writeBuffer());
  const out = await collectSchoolEnrollment({
    gradebookFiles: [{ path: 'Grade 5 ( Amazon )/Grading System/Wai Lin Tun.xlsx', buffer: await gradebookBuffer() }],
    progressFiles: [{ path: 'Grade 5 ( Amazon )/Progress Report/Wai Lin Tun.xlsx', buffer: pr }],
  });
  assert.equal(out.students[0].homeroom_teacher, 'Tr. Thuzar');
  assert.equal(out.issues.filter((i) => i.type === 'progress_without_gradebook').length, 0);
});

test('generic sheet tabs are not subjects; subject names are case-folded across workbooks', async () => {
  const make = async (tabs) => {
    const wb = new ExcelJS.Workbook();
    for (const [i, name] of tabs.entries()) {
      const ws = wb.addWorksheet(name);
      ws.addRow([null, null, SCHOOL]);
      ws.addRow([name, 'Type', 'TERM 1', 'T', 'T']);
      ws.addRow([name, 'Type', `Quiz ${i}`, 5, 5]);
    }
    return Buffer.from(await wb.xlsx.writeBuffer());
  };
  const out = await collectSchoolEnrollment({
    gradebookFiles: [
      { path: 'KG/Panda/Grading System/X.xlsx', buffer: await make(['ELA', 'Language', 'Sheet1']) },
      { path: 'KG/Panda/Grading System/Y.xlsx', buffer: await make(['language', 'Sheet 2']) },
    ],
  });
  assert.deepEqual(out.subjects, ['ELA', 'Language']);
});

test('progress matching ignores case differences in names', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('ELA');
  ws.addRow([null, SCHOOL]);
  ws.addRow(['Student Name', '']);
  ws.addRow(['Homeroom Teacher', 'Tr. Thuzar']);
  const pr = Buffer.from(await wb.xlsx.writeBuffer());
  const out = await collectSchoolEnrollment({
    gradebookFiles: [{ path: 'Grade 5 ( Amazon )/Grading System/Wai Lin Tun.xlsx', buffer: await gradebookBuffer() }],
    progressFiles: [{ path: 'Grade 5 ( Amazon )/Progress Report/Wai lin Tun.xlsx', buffer: pr }],
  });
  assert.equal(out.students[0].homeroom_teacher, 'Tr. Thuzar');
  assert.equal(out.issues.filter((i) => i.type === 'progress_without_gradebook').length, 0);
});

test('template workbooks are skipped, not enrolled as students', async () => {
  const out = await collectSchoolEnrollment({
    gradebookFiles: [{ path: 'Grade 7 ( Oracle )/Grading System/Grading System Template.xlsx', buffer: await gradebookBuffer() }],
    progressFiles: [{ path: 'Grade 7 ( Oracle )/Progress Report/Progress Report Template.xlsx', buffer: await progressBuffer() }],
  });
  assert.equal(out.totals.students, 0);
  assert.equal(out.issues.filter((i) => i.type === 'progress_without_gradebook').length, 0);
});

// ---- seam: real-folder robustness (2026-2027 school drop) ----

test('grade folders with the class in parentheses become grade + section', async () => {
  const out = await collectSchoolEnrollment({
    gradebookFiles: [
      { path: 'Grade 5 ( Amazon )/Grading System/Aung Min.xlsx', buffer: await gradebookBuffer() },
      { path: 'Grade 4/Apple/Grading System/Aung Min.xlsx', buffer: await gradebookBuffer() },
    ],
  });
  const names = out.classes.map((c) => c.name).sort();
  assert.deepEqual(names, ['Grade 4 Apple', 'Grade 5 Amazon']);
  const g5 = out.classes.find((c) => c.name === 'Grade 5 Amazon');
  assert.equal(g5.grade_level, 'Grade 5');
  assert.equal(g5.section, 'Amazon');
});

test('a broken workbook is reported as an issue and repaired when a repairer is provided', async () => {
  const good = await gradebookBuffer();
  const broken = Buffer.from('this is not a workbook');
  const withoutRepair = await collectSchoolEnrollment({
    gradebookFiles: [{ path: 'Grade 1/Kangaroo/Grading System/Aung Min.xlsx', buffer: broken }],
  });
  assert.deepEqual(withoutRepair.issues.map((i) => i.type), ['unreadable_workbook']);
  assert.equal(withoutRepair.students.length, 0);

  const repaired = await collectSchoolEnrollment({
    gradebookFiles: [{ path: 'Grade 1/Kangaroo/Grading System/Aung Min.xlsx', buffer: broken }],
    repairWorkbook: async () => good,
  });
  assert.deepEqual(repaired.issues.map((i) => i.type), []);
  assert.equal(repaired.students.length, 1);
});

test('reviewToEnrollmentPayload maps the review model to the enrollSchool payload', async () => {
  const { reviewToEnrollmentPayload } = await import('../app/school-enrollment-import.mjs');
  const review = {
    school: { name: SCHOOL, city: 'Yangon' },
    classes: [
      { class_id: 'grade-1-kangaroo', name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Safia' },
    ],
    students: [
      { name: 'Aung Min', class_id: 'grade-1-kangaroo' },
      { name: 'Ghost', class_id: 'no-such-class' },
    ],
    teachers: [{ name: 'Safia', subject_hint: '' }, { name: '' }],
  };
  const payload = reviewToEnrollmentPayload(review, { password: 'GoodPassw0rd!' });
  assert.equal(payload.request_type, 'school_enrollment');
  assert.deepEqual(payload.school, { name: SCHOOL, city: 'Yangon' });
  assert.equal(payload.account.password, 'GoodPassw0rd!');
  assert.deepEqual(payload.teachers, [{ name: 'Safia', subject_hint: '' }]);
  assert.deepEqual(payload.classes, [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Safia' }]);
  assert.deepEqual(payload.students, [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }], 'student of an unknown class is dropped');
  assert.deepEqual(payload.parents, []);
  // no password is invented
  assert.equal(reviewToEnrollmentPayload(review).account.password, '');
});
