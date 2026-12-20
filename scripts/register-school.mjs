#!/usr/bin/env node
// Register a whole school (classes, teachers, students, terms, current grades) into the
// PASMS local store, create ecosystem accounts with the owner's convention, write the
// credentials spreadsheet, and export the Pedalion roster JSON.
//
//   node scripts/register-school.mjs --school "Stardom Private School" --city Yangon \
//     --roster "/home/anthony/Downloads/Stardom Roster"
//
// Optional: --class "Grade 4/Apple" (one class only), --no-grades, --credentials-out <xlsx>,
//           --store <pacific-atlantic-sms.json>, --ledger <json>, --roster-out <json>
//
// Account convention (owner's rule, every school/student/staff):
//   number   = unique random 7 digits (student ID / employee number)
//   username = FirstName + LastName + number (no spaces; never changed)
//   password = number + enrollment date YYYYMMDD (user can change it)
//   one account works across PASMS, Pedalion, Skorz and Class Glasses.
//
// Idempotent: existing docs are kept, existing people keep their numbers/usernames.
// Never prints passwords; they live in the ledger and the credentials spreadsheet (0600).
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomInt } from 'node:crypto';
import * as nodeCrypto from 'node:crypto';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { collectSchoolEnrollment, configureWorkbookLibrary } from '../app/school-enrollment-import.mjs';
import { makeDrawingStripper } from '../app/workbook-repair.mjs';
import { ECOSYSTEM_APPS, configureCrypto, hashPassword } from '../app/school-accounts.mjs';
import { exportPedalionRoster } from '../app/roster-service.mjs';
import { gradeFromPercent } from '../sms/grading.mjs';

configureWorkbookLibrary(ExcelJS);
configureCrypto(nodeCrypto);

const args = process.argv.slice(2);
const opt = (name, fallback = '') => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const flag = (name) => args.includes(name);
const schoolName = opt('--school');
const city = opt('--city');
const rosterDir = opt('--roster');
const classPath = opt('--class');
const storePath = opt('--store', path.join(os.homedir(), '.config', 'Pacific Atlantic School Management System', 'pacific-atlantic-sms.json'));
const ledgerPath = opt('--ledger', path.join(os.homedir(), 'Documents', 'Anthony', 'pasms-accounts-ledger.json'));
const rosterOut = opt('--roster-out', path.join(os.homedir(), 'Desktop', 'pasms-e2e-artifacts', 'pasms-roster-import.json'));
const credentialsOut = opt('--credentials-out', path.join(os.homedir(), 'Documents', 'Anthony', 'Stardom_Private_School_credentials.xlsx'));
const importGrades = !flag('--no-grades');
if (!schoolName || !city || !rosterDir) {
  console.error('usage: node scripts/register-school.mjs --school <name> --city <city> --roster <folder> [--class <prefix>] [--no-grades]');
  process.exit(2);
}

const slug = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const now = new Date();
const enrolledAt = now.toISOString();
const enrollDate = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
const schoolId = slug(`${schoolName} ${city}`);
const termId = 't1-2026';

// ---- accounts ledger ----
await fs.mkdir(path.dirname(ledgerPath), { recursive: true });
let ledger = {};
try { ledger = JSON.parse(await fs.readFile(ledgerPath, 'utf8')); } catch { ledger = {}; }
ledger.people = ledger.people || {};
const usedNumbers = new Set(Object.values(ledger.people).map((p) => p.number));
const usedUsernames = new Set(Object.values(ledger.people).map((p) => String(p.username).toLowerCase()));

function accountFor(key, displayName, role, extra = {}) {
  if (ledger.people[key]) return ledger.people[key];
  const words = String(displayName).trim().split(/\s+/).filter(Boolean);
  const first = words[0] || 'Staff';
  const last = words.length > 1 ? words[words.length - 1] : '';
  const base = (first + last).replace(/[^A-Za-z0-9]/g, '');
  let number;
  let username;
  do {
    do { number = String(randomInt(1_000_000, 10_000_000)); } while (usedNumbers.has(number));
    username = base + number;
  } while (usedUsernames.has(username.toLowerCase()));
  usedNumbers.add(number);
  usedUsernames.add(username.toLowerCase());
  const rec = { number, username, password: number + enrollDate, enrolled_at: enrolledAt, role, name: displayName, ...extra };
  ledger.people[key] = rec;
  return rec;
}

// ---- read the roster ----
const repairWorkbook = makeDrawingStripper(JSZip);
const files = [];
async function walk(dir) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walk(full);
    else files.push(path.relative(rosterDir, full));
  }
}
await walk(rosterDir);
const inScope = (rel) => !classPath || rel.replace(/\\/g, '/').startsWith(classPath + '/');
const gradebookFiles = [];
const progressFiles = [];
for (const rel of files) {
  if (!inScope(rel)) continue;
  if (!/\.(xlsx|xlsm|xls|xlsx_)$/i.test(rel) || /template/i.test(path.basename(rel))) continue;
  const buffer = await fs.readFile(path.join(rosterDir, rel));
  if (/progress\s*report/i.test(rel)) progressFiles.push({ path: rel, buffer });
  else gradebookFiles.push({ path: rel, buffer });
}
if (!gradebookFiles.length) { console.error(`no Grading System workbooks under ${classPath || rosterDir}`); process.exit(1); }
console.log(`reading ${gradebookFiles.length} gradebooks + ${progressFiles.length} progress reports…`);
const model = await collectSchoolEnrollment({ gradebookFiles, progressFiles, repairWorkbook });

// ---- placeholders for unknown teachers ----
const PLACEHOLDER_NAMES = ['Jacob', 'Emma', 'Liam', 'Sofia', 'Noah', 'Mia', 'Ethan', 'Aria', 'Lucas', 'Zara', 'Kai', 'Nora', 'Omar', 'Ivy'];
let placeholderIndex = 0;
const usedTeacherNames = new Set(model.teachers.map((t) => t.name.toLowerCase()));
function placeholderTeacher() {
  for (let attempt = 0; attempt < 200; attempt++) {
    const base = PLACEHOLDER_NAMES[placeholderIndex % PLACEHOLDER_NAMES.length];
    const round = Math.floor(placeholderIndex / PLACEHOLDER_NAMES.length);
    placeholderIndex += 1;
    const name = `${base}${round ? ' ' + (round + 1) : ''}(placeholder)`;
    if (!usedTeacherNames.has(name.toLowerCase())) { usedTeacherNames.add(name.toLowerCase()); return name; }
  }
  return 'Teacher(placeholder)';
}

// ---- build all records in memory ----
const storeData = JSON.parse(await fs.readFile(storePath, 'utf8'));
for (const c of ['schools', 'users', 'teachers', 'classes', 'students', 'terms', 'grades']) if (!storeData[c] || typeof storeData[c] !== 'object') storeData[c] = {};
let added = 0;
const put = (collection, id, data) => {
  if (storeData[collection][id]) return false;
  storeData[collection][id] = data;
  added += 1;
  return true;
};

const schoolAccount = accountFor(`school:${schoolId}`, schoolName, 'school');
put('schools', schoolId, { school_id: schoolId, name: schoolName, city, created_at: enrolledAt });
put('terms', termId, { term_id: termId, name: 'Term 1', school_year: '2026-2027', school_id: schoolId, created_at: enrolledAt });
const schoolUserId = `user-school-${schoolAccount.number}`;
put('users', schoolUserId, {
  user_id: schoolUserId, account_kind: 'school', role: 'admin', username: schoolAccount.username,
  school_id: schoolId, school_name: schoolName, city, apps: [...ECOSYSTEM_APPS], employee_number: schoolAccount.number,
  ...hashPassword(schoolAccount.password), created_at: enrolledAt,
});

// teachers: the real homeroom names, a placeholder per class without one, a placeholder per subject
const teacherByKey = new Map();
const addTeacher = (name, subjectHint = '') => {
  const key = name.toLowerCase();
  if (teacherByKey.has(key)) return teacherByKey.get(key);
  const account = accountFor(`teacher:${key}`, name, 'teacher');
  const teacherId = slug(name) || `teacher-${account.number}`;
  const userId = `user-teacher-${account.number}`;
  const words = name.split(/\s+/);
  put('users', userId, {
    user_id: userId, account_kind: 'person', role: 'teacher', username: account.username,
    first_name: words[0], last_name: words.slice(1).join(' '), school_id: schoolId,
    linked_school_account: schoolUserId, apps: [...ECOSYSTEM_APPS], must_change_password: true,
    employee_number: account.number, ...hashPassword(account.password), created_at: enrolledAt,
  });
  put('teachers', teacherId, { teacher_id: teacherId, name, subject_id: slug(subjectHint) || 'general', school_id: schoolId, uid: userId, employee_number: account.number, created_at: enrolledAt });
  teacherByKey.set(key, { teacher_id: teacherId, user_id: userId, name });
  return teacherByKey.get(key);
};
for (const t of model.teachers) addTeacher(t.name, t.subject_hint || '');
for (const c of model.classes) if (c.homeroom_teacher) addTeacher(c.homeroom_teacher);
const placeholderByClass = new Map();
for (const c of model.classes) {
  if (c.homeroom_teacher) continue;
  const name = placeholderTeacher();
  placeholderByClass.set(c.class_id, name);
  addTeacher(name);
}
const knownSubjectHints = new Set(model.teachers.map((t) => String(t.subject_hint || '').toLowerCase()).filter(Boolean));
for (const s of model.subjects) {
  if (knownSubjectHints.has(String(s).toLowerCase())) continue;
  addTeacher(placeholderTeacher(), s);
}

// classes + students + grades
let gradeCount = 0;
for (const c of model.classes) {
  const classId = c.class_id;
  const homeroomName = c.homeroom_teacher || placeholderByClass.get(classId) || '';
  const homeroom = homeroomName ? teacherByKey.get(homeroomName.toLowerCase()) : null;
  const classStudents = model.students.filter((s) => s.class_id === classId);
  const studentIds = [];
  for (const s of classStudents) {
    const account = accountFor(`student:${classId}:${s.name.toLowerCase()}`, s.name, 'student', { class_id: classId });
    const studentId = account.number;
    const userId = `user-student-${studentId}`;
    const words = s.name.split(/\s+/);
    put('users', userId, {
      user_id: userId, account_kind: 'person', role: 'student', username: account.username,
      first_name: words[0], last_name: words.slice(1).join(' '), school_id: schoolId,
      linked_school_account: schoolUserId, apps: [...ECOSYSTEM_APPS], must_change_password: true,
      student_id: studentId, ...hashPassword(account.password), created_at: enrolledAt,
    });
    put('students', studentId, { student_id: studentId, name: s.name, grade_level: s.grade, class_id: classId, school_id: schoolId, uid: userId, created_at: enrolledAt });
    studentIds.push(studentId);

    if (!importGrades) continue;
    for (const [subject, totals] of Object.entries(s.subjects || {})) {
      if (!totals || !totals.given) continue;
      const score = Math.round((totals.scored / totals.given) * 1000) / 10;
      let derived;
      try { derived = gradeFromPercent(score); } catch { continue; } // the single grading authority
      const gradeId = `GR-${studentId}-${slug(subject)}`;
      const created = put('grades', gradeId, {
        grade_id: gradeId, student_id: studentId, class_id: classId, subject_id: slug(subject),
        score_percent: score, letter: derived.letter, passed: derived.passed, level: derived.level,
        term: '', teacher_id: homeroom?.teacher_id || '', graded_by: schoolUserId, graded_at: enrolledAt,
        source: 'stardom-workbook',
      });
      if (created) gradeCount += 1;
    }
  }
  put('classes', classId, {
    class_id: classId, name: c.name, grade_level: c.grade_level, school_id: schoolId,
    teacher_id: homeroom?.teacher_id || '', homeroom_teacher: homeroomName,
    student_ids: studentIds, created_at: enrolledAt,
  });
}

// one write of the whole store (LocalFirestore persists per doc; this is one file write)
await fs.writeFile(storePath, JSON.stringify(storeData, null, 2), { encoding: 'utf8', mode: 0o600 });
await fs.chmod(storePath, 0o600).catch(() => {});

// ---- Pedalion roster export (the real PASMS function) ----
const actor = { user_id: schoolUserId, role: 'admin', account_kind: 'school', school_id: schoolId };
const storeAdapter = { list: async (c) => Object.entries(storeData[c] || {}).map(([id, d]) => ({ id, ...d })) };
const roster = await exportPedalionRoster({ actor, store: storeAdapter, term_id: termId });
await fs.mkdir(path.dirname(rosterOut), { recursive: true });
await fs.writeFile(rosterOut, JSON.stringify(roster, null, 2), { mode: 0o600 });

// ---- credentials spreadsheet (from the ledger; regenerated every run) ----
const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet('Accounts');
ws.columns = [
  { header: 'Name', key: 'name', width: 30 },
  { header: 'Role', key: 'role', width: 10 },
  { header: 'Class / Subject', key: 'scope', width: 22 },
  { header: 'ID number / Employee number', key: 'number', width: 16 },
  { header: 'Username', key: 'username', width: 28 },
  { header: 'Password', key: 'password', width: 20 },
  { header: 'Enrolled at', key: 'enrolled_at', width: 26 },
];
const rows = Object.entries(ledger.people).map(([key, person]) => ({
  name: person.name, role: person.role, scope: person.class_id || '', number: person.number,
  username: person.username, password: person.password, enrolled_at: person.enrolled_at,
})).sort((a, b) => a.role.localeCompare(b.role) || a.scope.localeCompare(b.scope) || a.name.localeCompare(b.name));
for (const row of rows) ws.addRow(row);
ws.getRow(1).font = { bold: true };
await wb.xlsx.writeFile(credentialsOut);
await fs.chmod(credentialsOut, 0o600);

await fs.writeFile(ledgerPath, JSON.stringify(ledger, null, 2), { mode: 0o600 });

console.log(JSON.stringify({
  school_id: schoolId,
  school_username: schoolAccount.username,
  classes: Object.keys(storeData.classes).length,
  students_total: Object.keys(storeData.students).length,
  teachers_total: Object.keys(storeData.teachers).length,
  grades_total: Object.keys(storeData.grades).length,
  added_this_run: added,
  grades_added_this_run: gradeCount,
  accounts_in_ledger: Object.keys(ledger.people).length,
  roster_students: roster.students.length,
  roster_json: rosterOut,
  credentials_xlsx: credentialsOut,
  ledger: ledgerPath,
}, null, 2));
