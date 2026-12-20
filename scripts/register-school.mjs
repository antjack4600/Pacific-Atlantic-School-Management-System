#!/usr/bin/env node
// Register one real school (with one class, term, teacher and student) into the PASMS
// local store, create ecosystem accounts with the owner's convention, and export the
// Pedalion roster JSON.
//
//   node scripts/register-school.mjs \
//     --school "Stardom Private School" --city Yangon \
//     --roster "/home/anthony/Downloads/Stardom Roster" --class "Grade 4/Apple" \
//     --store "<userData>/pacific-atlantic-sms.json" \
//     --ledger ~/Documents/Anthony/pasms-accounts-ledger.json \
//     --roster-out ~/Desktop/pasms-e2e-artifacts/pasms-roster-import.json
//
// Account convention (owner's rule, every school/student/staff):
//   number   = unique random 7 digits (student id / employee number)
//   username = FirstName + LastName + number  (no spaces; never changed)
//   password = number + enrollment date YYYYMMDD (can be changed later)
//   the same account works across PASMS, Pedalion, Skorz and Class Glasses.
//
// Never prints passwords. The ledger (mode 600) keeps them for the school's records.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomInt } from 'node:crypto';
import ExcelJS from 'exceljs';
import { collectSchoolEnrollment, configureWorkbookLibrary } from '../app/school-enrollment-import.mjs';
import { makeDrawingStripper } from '../app/workbook-repair.mjs';
import * as nodeCrypto from 'node:crypto';
import { ECOSYSTEM_APPS, hashPassword, configureCrypto } from '../app/school-accounts.mjs';
import { exportPedalionRoster } from '../app/roster-service.mjs';
import { createLocalFirestore } from '../app/local-firestore.mjs';
import JSZip from 'jszip';

configureWorkbookLibrary(ExcelJS);
configureCrypto(nodeCrypto);

const args = process.argv.slice(2);
const opt = (name, fallback = '') => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const schoolName = opt('--school');
const city = opt('--city');
const rosterDir = opt('--roster');
const classPath = opt('--class');
const storePath = opt('--store', path.join(os.homedir(), '.config', 'Pacific Atlantic School Management System', 'pacific-atlantic-sms.json'));
const ledgerPath = opt('--ledger', path.join(os.homedir(), 'Documents', 'Anthony', 'pasms-accounts-ledger.json'));
const rosterOut = opt('--roster-out', path.join(os.homedir(), 'Desktop', 'pasms-e2e-artifacts', 'pasms-roster-import.json'));
if (!schoolName || !city || !rosterDir || !classPath) {
  console.error('usage: node scripts/register-school.mjs --school <name> --city <city> --roster <folder> --class "<Grade/Section>" [--store ...] [--ledger ...] [--roster-out ...]');
  process.exit(2);
}

const slug = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const now = new Date();
const enrolledAt = now.toISOString();
const enrollDate = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
const schoolId = slug(`${schoolName} ${city}`);

// ---- accounts ledger (keeps ids/usernames/passwords stable across re-runs) ----
await fs.mkdir(path.dirname(ledgerPath), { recursive: true });
let ledger = {};
try { ledger = JSON.parse(await fs.readFile(ledgerPath, 'utf8')); } catch { ledger = {}; }
ledger.people = ledger.people || {};
const usedNumbers = new Set(Object.values(ledger.people).map((p) => p.number));
const usedUsernames = new Set(Object.values(ledger.people).map((p) => p.username.toLowerCase()));

function accountFor(displayName, role) {
  const key = `${role}:${displayName.toLowerCase()}`;
  if (ledger.people[key]) return ledger.people[key];
  const words = String(displayName).trim().split(/\s+/).filter(Boolean);
  const first = words[0] || 'Staff';
  const last = words.length > 1 ? words[words.length - 1] : '';
  let number;
  do { number = String(randomInt(1_000_000, 10_000_000)); } while (usedNumbers.has(number));
  usedNumbers.add(number);
  let base = (first + last).replace(/[^A-Za-z0-9]/g, '') + number;
  let username = base;
  let n = 0;
  while (usedUsernames.has(username.toLowerCase())) { n += 1; username = base + n; }
  usedUsernames.add(username.toLowerCase());
  const rec = { number, username, password: number + enrollDate, enrolled_at: enrolledAt, role, name: displayName };
  ledger.people[key] = rec;
  return rec;
}

// ---- read the class workbooks (real data) ----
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
const classFiles = files.filter((f) => f.replace(/\\/g, '/').startsWith(classPath + '/'));
const gradebookFiles = [];
const progressFiles = [];
for (const rel of classFiles) {
  if (!/\.(xlsx|xlsm|xls|xlsx_)$/i.test(rel) || /template/i.test(path.basename(rel))) continue;
  const buffer = await fs.readFile(path.join(rosterDir, rel));
  if (/progress\s*report/i.test(rel)) progressFiles.push({ path: rel, buffer });
  else gradebookFiles.push({ path: rel, buffer });
}
if (!gradebookFiles.length) { console.error(`no Grading System workbooks under ${classPath}`); process.exit(1); }
const model = await collectSchoolEnrollment({ gradebookFiles, progressFiles, repairWorkbook });
const cls = model.classes[0];
const student = model.students[0];
if (!cls || !student) { console.error('could not read a class/student from the folder'); process.exit(1); }

// ---- build records ----
const schoolAccount = accountFor(schoolName, 'school');
const teacherName = cls.homeroom_teacher || 'Jacob(placeholder)';
const teacherAccount = accountFor(teacherName, 'teacher');
const studentAccount = accountFor(student.name, 'student');

const db = await createLocalFirestore(storePath);
const existingUsers = (await db.collection('users').get()).docs.map((d) => d.data() || {});
const put = async (collection, id, data) => {
  const ref = db.collection(collection).doc(id);
  const snap = await ref.get();
  if (snap && snap.exists) return false;
  await ref.set(data);
  return true;
};
const teacherId = slug(teacherName) || `teacher-${teacherAccount.number}`;
const classId = slug(cls.name);
const termId = 't1-2026';
const studentId = studentAccount.number;

const created = {};
created.school = await put('schools', schoolId, { school_id: schoolId, name: schoolName, city, created_at: enrolledAt });
created.schoolUser = await put('users', `user-school-${schoolAccount.number}`, {
  user_id: `user-school-${schoolAccount.number}`, account_kind: 'school', role: 'admin', username: schoolAccount.username,
  school_id: schoolId, school_name: schoolName, city, apps: [...ECOSYSTEM_APPS], employee_number: schoolAccount.number,
  ...hashPassword(schoolAccount.password), created_at: enrolledAt,
});
created.term = await put('terms', termId, { term_id: termId, name: 'Term 1', school_year: '2026-2027', school_id: schoolId, created_at: enrolledAt });
created.teacherUser = await put('users', `user-teacher-${teacherAccount.number}`, {
  user_id: `user-teacher-${teacherAccount.number}`, account_kind: 'person', role: 'teacher', username: teacherAccount.username,
  first_name: teacherName.split(/\s+/)[0], last_name: teacherName.split(/\s+/).slice(1).join(' '), school_id: schoolId,
  linked_school_account: `user-school-${schoolAccount.number}`, apps: [...ECOSYSTEM_APPS], must_change_password: true,
  employee_number: teacherAccount.number, ...hashPassword(teacherAccount.password), created_at: enrolledAt,
});
created.teacher = await put('teachers', teacherId, { teacher_id: teacherId, name: teacherName, subject_id: 'general', school_id: schoolId, uid: `user-teacher-${teacherAccount.number}`, employee_number: teacherAccount.number, created_at: enrolledAt });
created.class = await put('classes', classId, { class_id: classId, name: cls.name, grade_level: cls.grade_level, school_id: schoolId, teacher_id: teacherId, homeroom_teacher: teacherName, student_ids: [studentId], created_at: enrolledAt });
created.studentUser = await put('users', `user-student-${studentId}`, {
  user_id: `user-student-${studentId}`, account_kind: 'person', role: 'student', username: studentAccount.username,
  first_name: student.name.split(/\s+/)[0], last_name: student.name.split(/\s+/).slice(1).join(' '), school_id: schoolId,
  linked_school_account: `user-school-${schoolAccount.number}`, apps: [...ECOSYSTEM_APPS], must_change_password: true,
  student_id: studentId, ...hashPassword(studentAccount.password), created_at: enrolledAt,
});
created.student = await put('students', studentId, { student_id: studentId, name: student.name, grade_level: student.grade, class_id: classId, school_id: schoolId, uid: `user-student-${studentId}`, created_at: enrolledAt });

// ---- Pedalion roster export (the real PASMS function) ----
const actor = { user_id: `user-school-${schoolAccount.number}`, role: 'admin', account_kind: 'school', school_id: schoolId };
const storeAdapter = { list: async (c) => { const snap = await db.collection(c).get(); return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) })); } };
const roster = await exportPedalionRoster({ actor, store: storeAdapter, class_id: classId, term_id: termId });
await fs.mkdir(path.dirname(rosterOut), { recursive: true });
await fs.writeFile(rosterOut, JSON.stringify(roster, null, 2), { mode: 0o600 });

// ---- ledger ----
await fs.writeFile(ledgerPath, JSON.stringify(ledger, null, 2), { mode: 0o600 });

console.log(JSON.stringify({
  school_id: schoolId,
  school_name: schoolName,
  class_id: classId,
  class_name: cls.name,
  term: 'T1 2026', term_id: termId,
  teacher_id: teacherId,
  teacher_name: teacherName,
  teacher_user_id: `user-teacher-${teacherAccount.number}`,
  student_id: studentId,
  student_name: student.name,
  pasms_user_id: `user-student-${studentId}`,
  student_username: studentAccount.username,
  roster_json: rosterOut,
  roster_students: roster.students.length,
  created,
  ledger: ledgerPath,
}, null, 2));
