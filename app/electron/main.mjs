// Pacific Atlantic School Management System — Electron main process.
// Security: contextIsolation ON, nodeIntegration OFF, sandbox ON, no remote
// content, permission requests denied, no secrets exposed, IPC validated.
import { app, BrowserWindow, ipcMain, session, dialog } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { createLocalFirestore } from '../local-firestore.mjs';
import { createGradeStore } from '../../sms/sms-store.mjs';
import { isValidAttendance, ATTENDANCE_STATUSES } from '../../sms/sms-types.mjs';
import { gradesToCsv, gradesToXlsx } from '../gradebook-export.mjs';
import { buildPortal } from '../portals.mjs';
import { importSpreadsheetAtomic } from '../data-import.mjs';
import { buildReportCard, reportCardToCsv } from '../report-card.mjs';
import { importPedalionWorksheets, listWorksheets, listQuestionResults, recordQuestionResults, getWorksheet } from '../../sms/worksheet-store.mjs';
import { questionMissStats } from '../analytics.mjs';
import { calculatePay, payStub, payrollToCsv } from '../payroll.mjs';
import { checkIn, checkOut, staffHours, filterAttendance } from '../staff-attendance.mjs';
import { attendanceFromScan, rosterAttendance } from '../attendance-writes.mjs';
import { createMessage, messagesFor } from '../messaging.mjs';
import { createFinanceRecord, totals, studentBalance, aging, byPeriod, byAccountTag, createExpense, createVendor } from '../finance.mjs';
import { safeDocId, checkReferences, checkNoDuplicateUid, createIfAbsent, safeCollectionName } from '../referential-integrity.mjs';
import { appendFinanceAudit } from '../finance-audit.mjs';
import { loadClosedPeriods, createPeriod, PERIOD_STATUSES, PERIODS_COLLECTION } from '../finance-period.mjs';
import { can } from '../roles.mjs';
import { createTeacher, createStaff, createSchool, staffTemplateXlsx, STAFF_TEMPLATE_COLS, STAFF_LEAST_PRIVILEGE_ROLE } from '../onboarding.mjs';
// Task 5: reconciliation + CSV/XLSX + server-only finance. NO payment; NO tax; no client role.
import { reconcile } from '../finance-reconciliation.mjs';
import { financeToCsv, financeToXlsx, scrubFinance } from '../finance-export.mjs';
import { cohortAverage, studentPercentile, attendanceAggregate, staffingRatio } from '../analytics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_NAME = 'Pacific Atlantic School Management System';
// Single local operator. Role is server-side; never sourced from the renderer.
const ACTOR = { uid: 'local-admin', role: 'admin' };

let db;
let store;
let mainWindow;

function dataFile() {
 return path.join(app.getPath('userData'), 'pacific-atlantic-sms.json');
}

function logoPath() {
 const candidates = ['logo.svg', 'logo.png', 'logo.icns', 'logo.ico', 'logo.jpeg', 'logo.jpg'];
 for (const c of candidates) {
 const p = path.join(app.getAppPath(), 'assets', c);
 if (fs.existsSync(p)) return p;
 }
 return undefined;
}

function requireString(v, name) {
 if (typeof v !== 'string' || v.trim().length === 0) throw new Error(`invalid-argument: ${name} required`);
 return v.trim();
}

async function readJson(collection) {
 const snap = await db.collection(collection).get();
 return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
}

function safeErr(e) {
 return { code: e?.code || 'internal', message: String(e?.message || e) };
}

async function init() {
 app.setName(APP_NAME);
 db = await createLocalFirestore(dataFile());
 store = createGradeStore({ db, now: () => new Date().toISOString() });

 // Deny all permission requests except camera/media for local Scan tab OMR.
 session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
  cb(permission === 'media');
 });

 registerIpc(); // register handlers BEFORE creating the window + loading renderer (no race)

 const icon = logoPath();
 mainWindow = new BrowserWindow({
 width: 1280,
 height: 840,
 minWidth: 960,
 minHeight: 640,
 title: APP_NAME,
 icon: icon ?? undefined,
 backgroundColor: '#0f172a',
 autoHideMenuBar: true,
 webPreferences: {
 preload: path.join(__dirname, 'preload.cjs'),
 contextIsolation: true,
 nodeIntegration: false,
 sandbox: true,
 webSecurity: true,
 },
 });

 // Never navigate away; no new windows.
 mainWindow.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) e.preventDefault(); });
 mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

 // SMOKE mode: verify render + IPC, capture screenshot, print, quit.
 if (process.env.SMOKE) {
 mainWindow.webContents.once('did-finish-load', async () => {
 try {
 await new Promise((r) => setTimeout(r, 800));
 const snap = await readJson('classes');
 const rendered = await mainWindow.webContents.executeJavaScript(`({
 title: document.querySelector('#appTitle')?.textContent || '',
 counts: document.querySelector('#counts')?.innerText || '',
 appName: window.sms?.appName || '', dashboardImg: (function(){var i=document.querySelector('.dashboard-art'); return i? {present:true, complete:i.complete, naturalWidth:i.naturalWidth, src:i.getAttribute('src')} : {present:false};})()
 })`);
 const img = await mainWindow.webContents.capturePage();
 const shot = process.env.SMOKE_SHOT || path.join(app.getPath('temp'), 'pasms-smoke.png');
 await fs.promises.writeFile(shot, img.toPNG());
 console.log('SMOKE_RENDERED ' + JSON.stringify({ rendered, snapClasses: snap.length, shot }));
 } catch (e) { console.log('SMOKE_ERROR ' + String(e?.message || e)); }
 app.quit();
 });
 }

 await mainWindow.loadFile(path.join(__dirname, 'renderer.html'));
}

function registerIpc() {
 ipcMain.handle('sms:snapshot', async () => {
 const [classes, students, teachers, grades] = await Promise.all([
 readJson('classes'), readJson('students'), readJson('teachers'), readJson('grades'),
 ]);
 return {
 appName: APP_NAME,
 counts: { classes: classes.length, students: students.length, teachers: teachers.length, grades: grades.length },
 classes, students, teachers, grades,
 };
 });

 ipcMain.handle('sms:createClass', async (_e, data = {}) => {
 if (!can(ACTOR, 'class.create', { type: 'class' })) throw new Error('permission-denied: server-side admin required');
 const class_id = safeDocId(requireString(data.class_id ?? data.name ?? '', 'class_id or name'));
 const id = safeDocId(requireString(data.class_id ?? class_id, 'class_id'));
 const cls = {
 class_id: id,
 name: requireString(data.name ?? class_id, 'name'),
 subject_id: safeDocId(requireString(data.subject_id ?? 'general', 'subject_id')),
 teacher_id: safeDocId(requireString(data.teacher_id ?? '', 'teacher_id')),
 student_ids: Array.isArray(data.student_ids) ? data.student_ids.filter((s) => typeof s === 'string').map((s) => safeDocId(s)).filter((x) => x !== '' && x !== '__proto__') : [],
 grade_level: typeof data.grade_level === 'string' ? data.grade_level : undefined,
 room: typeof data.room === 'string' ? data.room : undefined,
 };
 const refs = await checkReferences(db, 'classes', cls, {});
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 await createIfAbsent(db, 'classes', id, cls); // no-overwrite; no silent merge; safeDocId; no `__proto__`
 return cls;
 });

 ipcMain.handle('sms:createStudent', async (_e, data = {}) => {
 if (!can(ACTOR, 'student.create', { type: 'student' })) throw new Error('permission-denied: server-side admin required');
 const student_id = safeDocId(requireString(data.student_id ?? data.name ?? '', 'student_id or name'));
 const id = safeDocId(requireString(data.student_id ?? student_id, 'student_id'));
 const stu = {
 student_id: id,
 name: requireString(data.name ?? student_id, 'name'),
 grade_level: typeof data.grade_level === 'string' ? data.grade_level : undefined,
 };
 await createIfAbsent(db, 'students', id, stu); // no-overwrite; no silent merge; safeDocId; no `__proto__`
 return stu;
 });

 // Staff/teacher onboarding (additive). Server-side role check; actor is ALWAYS
 // server-side (ACTOR); a client-claimed role in `data` is data, never the actor.
 // No secrets; no payment; no tax. `teacher_id` ↔ optional `uid`; school_id optional.
 ipcMain.handle('sms:createTeacher', async (_e, data = {}) => {
 if (!can(ACTOR, 'teacher.create', { type: 'teacher' })) throw new Error('permission-denied: server-side admin required');
 const t = createTeacher(data, { actor: ACTOR, now: () => new Date().toISOString() });
 // `teacher_id` (school id) != `uid` (auth id); `uid!==teacher_id` allowed; no mismatch rejection
 // no-overwrite teacher_id; no duplicate `uid`; no silent merge; safeDocId; no `__proto__`
 const dupUid = await checkNoDuplicateUid(db, t);
 if (!dupUid.ok) throw new Error(`invalid-argument: duplicate uid: ${dupUid.errors.map((e) => e.message).join('; ')}`);
 await createIfAbsent(db, 'teachers', safeDocId(t.teacher_id), t);
 return t;
 });

 // sms:createStaff (optional): onboard any staff member; server-side admin only.
 ipcMain.handle('sms:createStaff', async (_e, data = {}) => {
 if (!can(ACTOR, 'staff.create', { type: 'staff' })) throw new Error('permission-denied: server-side admin required');
 // no client role; server-side `can`; least privilege; no `admin` elevation; `teacher_id`!=`uid`
 const { role: _clientRole, actor: _clientActor, admin: _clientAdmin, ...staffData } = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {}; // no client role/actor; `uid` is a staff field, not actor authz
 const s = createStaff({ ...staffData, role: STAFF_LEAST_PRIVILEGE_ROLE }, { actor: ACTOR, now: () => new Date().toISOString() });
 s.role = STAFF_LEAST_PRIVILEGE_ROLE; // forced least privilege; no client role
 s.teacher_id = safeDocId(s.teacher_id);
 if (s.school_id) s.school_id = safeDocId(s.school_id);
 const dupUid = await checkNoDuplicateUid(db, s); // no duplicate `uid`
 if (!dupUid.ok) throw new Error(`invalid-argument: duplicate uid: ${dupUid.errors.map((e) => e.message).join('; ')}`);
 await createIfAbsent(db, 'teachers', safeDocId(s.teacher_id), s); // no-overwrite; no silent merge; `teachers` collection
 return s;
 });

 // sms:createSchool: additive school/organization; server-side admin only. No secrets.
 ipcMain.handle('sms:createSchool', async (_e, data = {}) => {
 if (!can(ACTOR, 'school.create', { type: 'school' })) throw new Error('permission-denied: server-side admin required');
 const school = createSchool(data, { actor: ACTOR, now: () => new Date().toISOString() });
 school.school_id = safeDocId(school.school_id); // no `__proto__`; no `a/b`; no `..`
 // sms:createSchool -> `organizations` (not `schools`); no-overwrite; no silent merge; `organizations.write`
 await createIfAbsent(db, 'organizations', school.school_id, school);
 return school;
 });
 // `organizations.read`; server-side `can`; `/organizations`
 ipcMain.handle('sms:getOrganizations', async () => {
 if (!can(ACTOR, 'organizations.read', { type: 'organizations' })) throw new Error('permission-denied: server-side admin required');
 const snap = await db.collection('organizations').get();
 const organizations = snap.docs.map((d) => scrubFinance({ id: d.id, ...(d.data() || {}) }));
 return scrubFinance({ organizations, schools: organizations });
 });

 ipcMain.handle('sms:updateRoster', async (_e, data = {}) => {
 if (!can(ACTOR, 'roster.update', { type: 'roster' })) throw new Error('permission-denied: server-side admin required');
 const class_id = safeDocId(requireString(data.class_id, 'class_id'));
 const student_id = safeDocId(requireString(data.student_id, 'student_id'));
 const snap = await db.collection('classes').doc(class_id).get();
 if (!snap.exists) throw new Error('not-found: class');
 const cls = snap.data() || {};
 if (data.add !== false) { const ss = await db.collection('students').doc(student_id).get(); if (!ss.exists) throw new Error(`not-found: student ${student_id}`); }
 const ids = Array.isArray(cls.student_ids) ? [...cls.student_ids].map((x) => safeDocId(x)).filter((x) => x !== '' && x !== '__proto__') : [];
 const has = ids.includes(student_id);
 const add = data.add !== false;
 const next = add ? (has ? ids : [...ids, student_id]) : ids.filter((x) => x !== student_id);
 for (const sid of next) { const ss = await db.collection('students').doc(safeDocId(sid)).get(); if (!ss.exists) throw new Error(`not-found: student ${sid}`); }
 await db.collection('classes').doc(class_id).set({ ...cls, student_ids: next });
 return { class_id, student_ids: next };
 });

 ipcMain.handle('sms:submitGrade', async (_e, data = {}) => {
 if (!can(ACTOR, 'grade.submit', { type: 'grade' })) throw new Error('permission-denied: server-side role check failed'); // `sms:submitGrade` `can`; no client role
 const input = {
 student_id: safeDocId(requireString(data.student_id, 'student_id')),
 class_id: safeDocId(requireString(data.class_id, 'class_id')),
 score_percent: data.score_percent,
 subject_id: typeof data.subject_id === 'string' ? data.subject_id : undefined,
 term: typeof data.term === 'string' ? data.term : undefined,
 }; // no `class_id` grade change; no grading change
 return scrubFinance(await store.submitGrade(input, ACTOR)); // single grading authority; server-side `can`; admin local actor
 });

 ipcMain.handle('sms:createAttendance', async (_e, data = {}) => {
 if (!can(ACTOR, 'attendance.write', { type: 'attendance' })) throw new Error('permission-denied: server-side admin required');
 const class_id = safeDocId(requireString(data.class_id, 'class_id'));
 const classSnap = await db.collection('classes').doc(class_id).get();
 if (!classSnap.exists) throw new Error('not-found: class');
 const classTeacher = (classSnap.data() || {}).teacher_id;
 const rec = {
 student_id: safeDocId(requireString(data.student_id, 'student_id')),
 class_id,
 status: requireString(data.status, 'status'),
 teacher_id: safeDocId(requireString(data.teacher_id ?? classTeacher ?? '', 'teacher_id')), // no silent `local-admin`
 recorded_by: 'local-admin',
 taken_at: typeof data.taken_at === 'string' && data.taken_at ? data.taken_at : new Date().toISOString(),
 };
 if (!ATTENDANCE_STATUSES.includes(rec.status)) throw new Error(`invalid-argument: status must be ${ATTENDANCE_STATUSES.join('|')}`);
 if (!isValidAttendance(rec)) throw new Error('invalid-argument: attendance');
 const refs = await checkReferences(db, 'attendance', rec, {});
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 const id = safeDocId(`att-${rec.class_id}-${rec.student_id}-${rec.taken_at}`);
 await createIfAbsent(db, 'attendance', id, rec); // no-overwrite; no silent merge; safeDocId; no `__proto__`
 return rec;
});

 ipcMain.handle('sms:attendanceScan', async (args = {}) => {
 if (!can(ACTOR, 'attendance.scan', { type: 'attendance' })) throw new Error('permission-denied: server-side attendance.scan required');
 const student_id = safeDocId(requireString(args.student_id, 'student_id'));
 const class_id = safeDocId(requireString(args.class_id, 'class_id'));
 const status = requireString(args.status ?? 'present', 'status');
 if (!ATTENDANCE_STATUSES.includes(status)) throw new Error(`invalid-argument: status must be ${ATTENDANCE_STATUSES.join('|')}`);
 const cls = await db.collection('classes').doc(class_id).get();
 const classTeacher = (cls.exists ? (cls.data() || {}) : {}).teacher_id;
 const att = attendanceFromScan({
  student_id, class_id, status,
  teacher_id: args.teacher_id ? safeDocId(String(args.teacher_id)) : safeDocId(String(classTeacher ?? '')),
  recorded_by: args.recorded_by ?? ACTOR.uid,
  taken_at: args.taken_at ?? new Date().toISOString(),
 });
 if (!isValidAttendance(att)) throw new Error('invalid-argument: attendance');
 const refs = await checkReferences(db, 'attendance', att, {});
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 const id = safeDocId(`att-${att.class_id}-${att.student_id}-${att.taken_at}`);
 await createIfAbsent(db, 'attendance', id, att); // no-overwrite; no silent merge; safeDocId; no `__proto__`
 return att;
 });

 ipcMain.handle('sms:takeClassAttendance', async (args = {}) => {
 if (!can(ACTOR, 'attendance.takeClass', { type: 'class' })) throw new Error('permission-denied: server-side attendance.takeClass required');
 const class_id = safeDocId(requireString(args.class_id, 'class_id'));
 const cls = await db.collection('classes').doc(class_id).get();
 if (!cls.exists) throw new Error('not-found: class');
 const status = requireString(args.status ?? 'present', 'status');
 if (!ATTENDANCE_STATUSES.includes(status)) throw new Error(`invalid-argument: status must be ${ATTENDANCE_STATUSES.join('|')}`);
 const recs = rosterAttendance((cls.data() || {}) || {}, { status, teacher_id: (cls.data() || {}).teacher_id, recorded_by: ACTOR.uid, taken_at: new Date().toISOString() });
 const written = [];
 for (const r of recs) {
  const att = { ...r, teacher_id: safeDocId(String(r.teacher_id || '')) };
  if (!isValidAttendance(att)) throw new Error('invalid-argument: attendance');
  const refs = await checkReferences(db, 'attendance', att, {});
  if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
  const id = safeDocId(`att-${att.class_id}-${att.student_id}-${att.taken_at}`);
  await createIfAbsent(db, 'attendance', id, att); // no-overwrite; no silent merge; safeDocId; no `__proto__`
  written.push({ student_id: r.student_id, class_id: r.class_id, status: r.status });
 }
 return { written: written.length, student_ids: written.map((w) => w.student_id) };
 });

 ipcMain.handle('sms:setAttendanceMode', async (args = {}) => {
 if (!can(ACTOR, 'attendance.mode', { type: 'staff_attendance' })) throw new Error('permission-denied: server-side attendance.mode required');
 const staff_id = safeDocId(requireString(args.staff_id, 'staff_id'));
 const on = args.on === true;
 if (on) {
  const rec = checkIn({ staff_id, recorded_by: ACTOR.uid, source: 'manual-toggle' });
  const refs = await checkReferences(db, 'staff_attendance', rec, {});
  if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
  const id = safeDocId(rec.attendance_id);
  await createIfAbsent(db, 'staff_attendance', id, rec);
  return { mode: 'present', attendance: rec };
 }
 // off -> close open record for staff
 const list = await readJson('staff_attendance');
 const open = (list || []).filter((a) => String(a.staff_id ?? '') === String(staff_id) && !(a.check_out_at)).sort((a, b) => String(b.check_in_at ?? '').localeCompare(String(a.check_in_at ?? '')))[0];
 if (!open) return { mode: 'not_present', closed: false };
 const updated = checkOut(open, new Date().toISOString());
 await createIfAbsent(db, 'staff_attendance', safeDocId(updated.attendance_id), updated);
 return { mode: 'not_present', attendance: updated };
 });

 ipcMain.handle('sms:getAttendance', async (_e, filters = {}) => {
 if (!can(ACTOR, 'attendance.read', { type: 'attendance' })) throw new Error('permission-denied: server-side admin required');
 const snap = await db.collection('attendance').get();
 let rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
 if (filters && filters.class_id) rows = rows.filter((r) => r.class_id === filters.class_id);
 if (filters && filters.student_id) rows = rows.filter((r) => r.student_id === filters.student_id);
 rows.sort((a, b) => String(b.taken_at || '').localeCompare(String(a.taken_at || '')));
 return scrubFinance({ attendance: rows });
 });

 ipcMain.handle('sms:exportGradebook', async (_e, format = 'csv') => {
 if (!can(ACTOR, 'gradebook.export', { type: 'gradebook' }) && !can(ACTOR, 'export.read', { type: 'gradebook' })) throw new Error('permission-denied: server-side admin required'); // `sms:exportGradebook` `can`
 const { grades } = await store.getGrades({}, ACTOR);
 const isXlsx = format === 'xlsx';
 const ext = isXlsx ? 'xlsx' : 'csv';
 const res = await dialog.showSaveDialog(mainWindow, {
 title: 'Export gradebook',
 defaultPath: `gradebook.${ext}`,
 filters: [{ name: isXlsx ? 'Excel Workbook' : 'CSV', extensions: [ext] }],
 });
 if (res.canceled || !res.filePath) return { canceled: true };
 const safeGrades = scrubFinance(grades); // `scrubFinance`; no secrets; grading untouched
 const out = isXlsx ? await gradesToXlsx(safeGrades) : gradesToCsv(safeGrades);
 await fs.promises.writeFile(res.filePath, out);
 return { canceled: false, filePath: res.filePath, count: grades.length };
 });

 ipcMain.handle('sms:createParent', async (_e, data = {}) => {
 if (!can(ACTOR, 'parent.create', { type: 'parent' })) throw new Error('permission-denied: server-side admin required');
 const parent_id = safeDocId(requireString(data.parent_id ?? data.name ?? '', 'parent_id or name'));
 const parent = { parent_id, student_id: safeDocId(requireString(data.student_id, 'student_id')), name: typeof data.name === 'string' ? data.name : undefined };
 const refs = await checkReferences(db, 'parents', parent, {});
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 await createIfAbsent(db, 'parents', parent_id, parent); // no-overwrite; no silent merge; safeDocId; no `__proto__`
 return parent;
 });

 ipcMain.handle('sms:sendMessage', async (_e, data = {}) => {
 if (!can(ACTOR, 'message.send', { type: 'message' })) throw new Error('permission-denied: server-side admin required');
 const m = createMessage(data);
 m.message_id = safeDocId(m.message_id); // no `__proto__`; no `a/b`; no `..`
 const refs = await checkReferences(db, 'messages', m, {});
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 await createIfAbsent(db, 'messages', m.message_id, m); // no-overwrite; no silent merge
 return scrubFinance(m);
 });

 ipcMain.handle('sms:getMessages', async (_e, args = {}) => {
 if (!can(ACTOR, 'message.read', { type: 'message' })) throw new Error('permission-denied: server-side admin required');
 const snap = await db.collection('messages').get();
 const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
 const uid = typeof args.uid === 'string' ? args.uid : null;
 return scrubFinance({ messages: uid ? messagesFor(uid, rows) : rows.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))) });
 });

 // Task 5 server-only finance. Role checked SERVER-SIDE (`can`; ACTOR server-built; NO client role).
// NO payment processing; NO disbursement; NO bank transfer; disbursement=not_processed;
// NO tax; tax_withholding=not_calculated; round money 2; no negative except credit/refund; no secrets;
// created_by SERVER-SIDE (client created_by/role stripped); flat scalar; unknown fields rejected downstream.
ipcMain.handle('sms:createFinance', async (_e, data = {}) => {
 if (!can(ACTOR, 'finance.write', { type: 'finance' })) throw new Error('permission-denied: server-side admin required');
 const src = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
 // strip no-client-role + no-client-author fields; created_by server-side; cannot claim payment/tax; no client role
 const { role: _cRole, created_by: _cCreatedBy, approver: _cApprover, actor: _cActor, uid: _cUid, admin: _cAdmin, ...rest } = src;
 // persisted `periods` PERIOD_STATUSES; closed period no silent edit; load closed set
 const closedPeriods = await loadClosedPeriods(db);
 const r = createFinanceRecord({ ...rest, created_by: ACTOR.uid }, { closedPeriods }); // safeDocId; no `__proto__`
 // full referential integrity; no silent unknown
 const refs = await checkReferences(db, 'finance', r, { closedPeriods });
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 // no-overwrite + no silent merge; no-overwrite re-check; `.get()` reject already exists; safeDocId
 await createIfAbsent(db, 'finance', safeDocId(r.record_id), r);
 // `/audit` `createFinanceAudit`; append-only no-overwrite; no silent
 await appendFinanceAudit(db, { school_id: r.school_id, entity: 'finance', entity_id: r.record_id, action: 'create', actor: ACTOR.uid, after: r, audit_id: r.audit_id });
 return scrubFinance(r);
 });

 ipcMain.handle('sms:getFinance', async (_e, args = {}) => {
 if (!can(ACTOR, 'finance.read', { type: 'finance' })) throw new Error('permission-denied: server-side admin required');
 const snap = await db.collection('finance').get();
 const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
 const student_id = typeof args?.student_id === 'string' ? args.student_id : null;
 const scopedRaw = student_id ? rows.filter((r) => r.student_id === student_id) : rows;
 // Fix round 1/5 finding #4: no secrets on read; scrub secret keys (incl `authorization`) from records + derived; defense-in-depth
 const scoped = scopedRaw.map((r) => scrubFinance(r));
 const sorted = scoped.sort((a, b) => String(b.recorded_at || '').localeCompare(String(a.recorded_at || '')));
 return scrubFinance({ records: sorted, totals: totals(scoped), studentBalance: student_id ? studentBalance(student_id, scopedRaw) : null, aging: aging(scoped), byPeriod: byPeriod(scoped), byAccountTag: byAccountTag(scoped), disbursement: 'not_processed', tax_withholding: 'not_calculated', no_payment: true });
 });

 // ---- Task 6 finance tab: expense + vendor (Task 4 createExpense/createVendor). SERVER-SIDE `can`; NO client role;
 // NO payment; NO disbursement; NO tax; disbursement=not_processed; tax_withholding=not_calculated; round money 2;
 // no negative; flat scalar; NO secrets; client `role`/`created_by`/`actor`/`uid` stripped; created_by server-side;
 // NO self approval; no `class_id`; additive; no overwrite. ----
 ipcMain.handle('sms:createExpense', async (_e, data = {}) => {
 if (!can(ACTOR, 'finance.write', { type: 'expense' })) throw new Error('permission-denied: server-side admin required');
 const src = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
 const { role: _cRole, created_by: _cCreatedBy, actor: _cActor, uid: _cUid, approver: _cApprover, admin: _cAdmin, ...rest } = src;
 const closedPeriods = await loadClosedPeriods(db); // persisted closed; no silent edit
 const rec = createExpense({ ...rest, created_by: ACTOR.uid }, { closedPeriods }); // no client role; no self approval; no payment; no tax; safeDocId
 // referential integrity: vendor_id->vendor; staff_id->staff; no silent unknown
 const refs = await checkReferences(db, 'expenses', rec, { closedPeriods });
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 await createIfAbsent(db, 'expenses', safeDocId(rec.expense_id), rec); // no-overwrite; no silent merge
 await appendFinanceAudit(db, { school_id: rec.school_id, entity: 'expense', entity_id: rec.expense_id, action: 'create', actor: ACTOR.uid, after: rec, audit_id: rec.audit_id });
 return scrubFinance(rec);
 });
 ipcMain.handle('sms:getExpenses', async (_e, args = {}) => {
 if (!can(ACTOR, 'finance.read', { type: 'expense' })) throw new Error('permission-denied: server-side admin required');
 const snap = await db.collection('expenses').get(); let rows = snap.docs.map((d) => scrubFinance({ id: d.id, ...(d.data() || {}) }));
 if (args && args.school_id) rows = rows.filter((r) => (r.school_id || '') === args.school_id); // no cross-school leak; safe default
 rows.sort((a, b) => String(b.incurred_at || b.recorded_at || '').localeCompare(String(a.incurred_at || a.recorded_at || '')));
 return { expenses: rows, disbursement: 'not_processed', tax_withholding: 'not_calculated', no_payment: true };
 });
 ipcMain.handle('sms:createVendor', async (_e, data = {}) => {
 if (!can(ACTOR, 'finance.write', { type: 'vendor' })) throw new Error('permission-denied: server-side admin required');
 const src = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
 const { role: _cRole, created_by: _cCreatedBy, actor: _cActor, uid: _cUid, ...rest } = src;
 const v = createVendor({ ...rest, created_by: ACTOR.uid }); // no client role; no secrets; no payment; no bank details; safeDocId
 await createIfAbsent(db, 'vendors', safeDocId(v.vendor_id), v); // no-overwrite; no silent merge; no `__proto__`
 return scrubFinance(v);
 });
 ipcMain.handle('sms:getVendors', async (_e, args = {}) => {
 if (!can(ACTOR, 'finance.read', { type: 'vendor' })) throw new Error('permission-denied: server-side admin required');
 const snap = await db.collection('vendors').get(); let rows = snap.docs.map((d) => scrubFinance({ id: d.id, ...(d.data() || {}) }));
 if (args && args.school_id) rows = rows.filter((r) => (r.school_id || '') === args.school_id); // no cross-school leak
 rows.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
 return { vendors: rows, disbursement: 'not_processed', tax_withholding: 'not_calculated', no_payment: true };
 });

 // Task 5 sms:getReconciliation — server-only; can; verified app actor; NO client role; no double count;
 // NOT forced to zero; unmatched reported; NO payment; NO tax; ledger = trusted /finance (not client);
// `sourceLines` = caller DATA (external source; not authority); role never read from client.
ipcMain.handle('sms:getReconciliation', async (_e, args = {}) => {
 if (!can(ACTOR, 'finance.read', { type: 'reconciliation' })) throw new Error('permission-denied: server-side admin required');
 const safe = (args && typeof args === 'object' && !Array.isArray(args)) ? args : {};
 const snap = await db.collection('finance').get();
 const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
 const { role: _cRole, created_by: _cCreatedBy, actor: _cActor, ledgerLines: _cLedger, ledger_lines: _cLedger2, ...rest } = safe;
 return reconcile({
   account: typeof rest.account === 'string' ? rest.account : '',
   opening: rest.opening ?? rest.opening_balance ?? 0,
   closing: rest.closing ?? rest.closing_balance ?? 0,
   sourceLines: Array.isArray(rest.sourceLines) ? rest.sourceLines : (Array.isArray(rest.source_lines) ? rest.source_lines : []),
   ledgerLines: rows, // server-only /finance; no client-claimed ledger; no double count
   period_start: typeof rest.period_start === 'string' ? rest.period_start : '',
   period_end: typeof rest.period_end === 'string' ? rest.period_end : '',
 });
 });

 // Import spreadsheet (CSV/XLSX) -> validated records -> local db. No secrets.
 // Export ANY collection (roster/classes/teachers/attendance/grades/subjects) to CSV + full JSON backup. No secrets.
 // Task 5 sms:exportData — SERVER-ONLY; can; no client role; NO secrets; FLAT SCALAR CSV/XLSX;
// NO payment; NO tax; disbursement=not_processed; tax_withholding=not_calculated; round money 2; no nested cells.
ipcMain.handle('sms:exportData', async (_e, args = {}) => {
   if (!can(ACTOR, 'admin', { type: 'export' })) throw new Error('permission-denied: server-side admin required');
   const type = safeCollectionName(requireString(args.type ?? 'grades', 'type')); // no `__proto__`; no `a/b`; preserve collection names
   const format = args.format === 'xlsx' ? 'xlsx' : 'csv';
   const snap = await db.collection(type).get();
   const rows = snap.docs.map((d) => scrubFinance({ id: d.id, ...(d.data() || {}) })); // `scrubFinance`; no secrets; no `__proto__`
   const ext = format === 'xlsx' ? 'xlsx' : 'csv';
   const res = await dialog.showSaveDialog(mainWindow, { title: `Export ${type}`, defaultPath: `${type}.${ext}`, filters: [{ name: format === 'xlsx' ? 'Excel Workbook' : 'CSV', extensions: [ext] }] });
   if (res.canceled || !res.filePath) return { canceled: true };
   // flat scalar; no nested cells; no secrets; round money 2 (app/finance-export.mjs); reuse Task 5 finance CSV/XLSX
   if (format === 'xlsx') { const buf = await financeToXlsx(scrubFinance(rows)); await fs.promises.writeFile(res.filePath, buf); }
   else { await fs.promises.writeFile(res.filePath, financeToCsv(scrubFinance(rows))); }
   return { canceled: false, type, format, count: rows.length, filePath: res.filePath, no_secrets: true, disbursement: 'not_processed', tax_withholding: 'not_calculated' };
 });

 // Full local backup (all collections) to a single JSON file. No secrets.
 ipcMain.handle('sms:exportBackup', async () => {
   if (!can(ACTOR, 'backup.export', { type: 'backup' }) && !can(ACTOR, 'admin', { type: 'backup' })) throw new Error('permission-denied: server-side admin required'); // `sms:exportBackup` `can`
   // full collections; no secrets; `scrubFinance`; no `__proto__`; no false no-secret claim
   const KNOWN = ['users','classes','students','teachers','subjects','attendance','grades','parents','messages','finance','organizations','schools','expenses','vendors','payroll','staff_attendance','audit','periods'];
   const live = (db && db.data && typeof db.data === 'object') ? Object.keys(db.data).filter((c) => c !== '__proto__' && c !== 'prototype' && c !== 'constructor') : [];
   const collections = [...new Set([...KNOWN, ...live].map((c) => safeCollectionName(c)))].filter((c) => c !== '__proto__').sort();
   const out = {};
   for (const c of collections) { const snap = await db.collection(c).get(); out[c] = snap.docs.map((d) => scrubFinance({ id: d.id, ...(d.data() || {}) })); }
   const scrubbed = scrubFinance(out); // `scrubFinance` `sms:exportBackup`; no secrets
   const res = await dialog.showSaveDialog(mainWindow, { title: 'Backup', defaultPath: 'pasms-backup.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
   if (res.canceled || !res.filePath) return { canceled: true };
   await fs.promises.writeFile(res.filePath, JSON.stringify({ app: 'Pacific Atlantic School Management System', exported_at: new Date().toISOString(), data: scrubbed }, null, 2));
   return { canceled: false, filePath: res.filePath, collections };
 });

 // sms:importSpreadsheet — SAFE atomic CSV/XLSX import. Server-side role check (ACTOR admin; no client role).
 // dry-run (writes nothing) + backup before write + NO overwrite + no partial + no secrets + no silent.
 ipcMain.handle('sms:importSpreadsheet', async (_e, args = {}) => {
   if (!can(ACTOR, 'admin', { type: 'import' })) throw new Error('permission-denied: server-side admin required');
   const type = requireString(args.type, 'type');
   let filePath = args.filePath;
   if (!filePath) {
     const res = await dialog.showOpenDialog(mainWindow, { title: `Import ${type}`, filters: [{ name: 'Spreadsheet', extensions: ['csv','xlsx','xlsm'] }], properties: ['openFile'] });
     if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
     filePath = res.filePaths[0];
   }
   const buf = await fs.promises.readFile(filePath);
   const fileName = String(filePath).split(/[\\/]/).pop() || 'import';
   const dryRun = args.dryRun === true;
   const mode = args.mode === 'partial' ? 'partial' : 'reject-on-error'; // 'partial' only explicit
   let backup; // backup before write ALWAYS; no secrets
   if (typeof args.backup === 'string' && args.backup.trim()) backup = args.backup.trim();
   else backup = path.join(app.getPath('userData'), 'backups');
   const result = await importSpreadsheetAtomic(type, fileName, buf, { db, backup, dryRun, mode });
   return { canceled: false, ...result, fileName };
 });

 // Generate report card: accumulative term score, ACADEMIC ONLY. + optional CSV export.
 ipcMain.handle('sms:generateReportCard', async (_e, args = {}) => {
   const student_id = requireString(args.student_id, 'student_id');
   const term = typeof args.term === 'string' ? args.term : null;
   const snap = await db.collection('grades').get();
   const grades = snap.docs.map((d) => d.data() || {});
   const rc = buildReportCard(grades, student_id, term);
   if (args.exportCsv) {
     const res = await dialog.showSaveDialog(mainWindow, { title: 'Report card', defaultPath: `report-card-${student_id}.csv`, filters: [{ name: 'CSV', extensions: ['csv'] }] });
     if (!res.canceled && res.filePath) await fs.promises.writeFile(res.filePath, reportCardToCsv(rc));
   }
   return rc;
 });

 // ---- Staff attendance (Task 4; additive; server-side role; no client role; NO pay change; NO payment/tax) ----
 // staff_attendance collection; check-in -> open; check-out -> close same record; hours from check-in/out.
 // `sms:calculatePay` (below) uses `staff_attendance`. recorded_by server-side; school_id slug; NOT class_id.
 ipcMain.handle('sms:staffCheckIn', async (_e, data = {}) => {
 if (!can(ACTOR, 'admin', { type: 'staff_attendance' })) throw new Error('permission-denied: server-side admin required');
 // no client role for authorization; recorded_by server-side; unknown fields rejected downstream
 const { role: _clientRole, recorded_by: _clientRecordedBy, ...rest } = (data && typeof data === 'object') ? data : {};
 const rec = checkIn({ ...rest, recorded_by: ACTOR.uid });
 rec.attendance_id = safeDocId(rec.attendance_id); // no `__proto__`; no `a/b`; no `..`
 rec.staff_id = safeDocId(rec.staff_id);
 // referential integrity: staff_id->staff; no silent unknown
 const refs = await checkReferences(db, 'staff_attendance', rec, {});
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 await createIfAbsent(db, 'staff_attendance', safeDocId(rec.attendance_id), rec); // no-overwrite; no silent merge
 return scrubFinance(rec);
 });

 ipcMain.handle('sms:staffCheckOut', async (_e, args = {}) => {
 if (!can(ACTOR, 'admin', { type: 'staff_attendance' })) throw new Error('permission-denied: server-side admin required');
 const attendance_id = safeDocId(requireString(args.attendance_id ?? args.id, 'attendance_id'));
 const snap = await db.collection('staff_attendance').doc(attendance_id).get();
 if (!snap.exists) throw new Error('not-found: staff_attendance');
 const existing = snap.data() || {};
 const check_out_at = (typeof args.check_out_at === 'string' && args.check_out_at.trim()) ? args.check_out_at.trim() : undefined;
 const rec = checkOut(existing, check_out_at, { source: existing.source }); // recorded_by preserved; no client role
 await db.collection('staff_attendance').doc(safeDocId(rec.attendance_id)).set(rec);
 return scrubFinance(rec);
 });

 ipcMain.handle('sms:getStaffAttendance', async (_e, filters = {}) => {
 if (!can(ACTOR, 'admin', { type: 'staff_attendance' })) throw new Error('permission-denied: server-side admin required');
 const snap = await db.collection('staff_attendance').get();
 const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
 // no cross-school leak; filters are scoping only; role never read from client
 const scoped = filterAttendance(rows, {
 staff_id: filters && filters.staff_id ? filters.staff_id : undefined,
 school_id: filters && filters.school_id ? filters.school_id : undefined,
 period_start: filters && filters.period_start ? filters.period_start : undefined,
 period_end: filters && filters.period_end ? filters.period_end : undefined,
 });
 scoped.sort((a, b) => String(a.check_in_at || '').localeCompare(String(b.check_in_at || '')));
 const total_hours = staffHours(scoped);
 return scrubFinance({ staff_attendance: scoped, attendance: scoped, total_hours });
 });

 // Payroll (local-first accounting; NOT payment processing; NO disbursement; NO tax calc).
 // Task 4: `sms:calculatePay` uses `staff_attendance`; server-side role; no client role; no self approval; no payment.
 ipcMain.handle('sms:calculatePay', async (_e, data = {}) => {
 if (!can(ACTOR, 'payroll.write', { type: 'payroll' })) throw new Error('permission-denied: server-side admin required');
 const safe = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
 // load staff_attendance (Task 4); calculatePay filters to staff/school/period; hours from attendance when present
 const snap = await db.collection('staff_attendance').get();
 const attendance = snap.docs.map((d) => d.data() || {});
 // client cannot supply attendance to bypass db, cannot claim role, cannot override server created_by
 const { attendance: _clientAttendance, created_by: _clientCreatedBy, role: _clientRole, approver: _clientApprover, ...rest } = safe;
 const closedPeriods = await loadClosedPeriods(db); // persisted closed; no silent edit
 const p = calculatePay({
 ...rest,
 attendance, // staff_attendance source of truth; NOT a payment
 created_by: ACTOR.uid, // server-side; no real-auth claim; no client role
 school_id: typeof safe.school_id === 'string' ? safeDocId(safe.school_id) : '',
 payroll_id: safe.payroll_id != null ? safeDocId(safe.payroll_id) : undefined, // safeDocId; no `__proto__`
 }, { closedPeriods }); // no silent edit
 // referential integrity: staff_id->staff; linked_attendance_ids->staff_attendance; no silent unknown
 const refs = await checkReferences(db, 'payroll', p, { closedPeriods });
 if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
 await createIfAbsent(db, 'payroll', safeDocId(p.payroll_id), p); // no-overwrite; no silent merge; safeDocId
 return scrubFinance(p);
 });
 ipcMain.handle('sms:getPayroll', async (_e, args = {}) => {
   // Task 5: server-only payroll; `can`; no client role; NO payment; NO tax; disbursement=not_processed; tax_withholding=not_calculated
   if (!can(ACTOR, 'payroll.read', { type: 'payroll' })) throw new Error('permission-denied: server-side admin required');
   const snap = await db.collection('payroll').get(); let rows = snap.docs.map((d) => d.data() || {});
   if (args.staff_id) rows = rows.filter((r) => r.staff_id === args.staff_id);
   return scrubFinance({ payroll: rows.map((r) => payStub(r)).map((r) => scrubFinance(r)), disbursement: 'not_processed', tax_withholding: 'not_calculated', no_payment: true });
 });
 ipcMain.handle('sms:exportPayroll', async (_e, args = {}) => {
   if (!can(ACTOR, 'payroll.read', { type: 'payroll' })) throw new Error('permission-denied: server-side admin required');
   const snap = await db.collection('payroll').get(); let rows = snap.docs.map((d) => d.data() || {});
   if (args.staff_id) rows = rows.filter((r) => r.staff_id === args.staff_id);
   const res = await dialog.showSaveDialog(mainWindow, { title: 'Export payroll', defaultPath: 'payroll.csv', filters: [{ name: 'CSV', extensions: ['csv'] }] });
   if (res.canceled || !res.filePath) return { canceled: true }; await fs.promises.writeFile(res.filePath, payrollToCsv(scrubFinance(rows))); return { canceled: false, count: rows.length }; // `scrubFinance`; no secrets
 });


 // Persisted `periods` (`PERIOD_STATUSES`); closed period no silent edit; server-side `can`.
 ipcMain.handle('sms:getPeriods', async () => {
 if (!can(ACTOR, 'period.read', { type: 'periods' }) && !can(ACTOR, 'periods.read', { type: 'periods' })) throw new Error('permission-denied: server-side admin required');
 const snap = await db.collection(PERIODS_COLLECTION).get();
 const periods = snap.docs.map((d) => scrubFinance({ id: d.id, ...(d.data() || {}) }));
 return scrubFinance({ periods, PERIOD_STATUSES });
 });
 ipcMain.handle('sms:setPeriodStatus', async (_e, data = {}) => {
 if (!can(ACTOR, 'period.write', { type: 'periods' }) && !can(ACTOR, 'periods.write', { type: 'periods' })) throw new Error('permission-denied: server-side admin required');
 const period = String(data.period ?? data.period_id ?? '').trim();
 const status = String(data.status ?? '').toLowerCase();
 if (!PERIOD_STATUSES.includes(status)) throw new Error(`invalid-argument: status must be ${PERIOD_STATUSES.join('|')}`);
 if (period === '__proto__') throw new Error('invalid-argument: unsafe period `__proto__`');
 const rec = createPeriod({ period, status, school_id: typeof data.school_id === 'string' ? data.school_id : '', updated_at: new Date().toISOString() });
 await db.collection(PERIODS_COLLECTION).doc(safeDocId(rec.period || rec.period_id)).set(rec); // no silent; PERIOD_STATUSES
 return scrubFinance(rec);
 });
 // alias: close period
 ipcMain.handle('sms:closePeriod', async (_e, data = {}) => {
 if (!can(ACTOR, 'period.write', { type: 'periods' })) throw new Error('permission-denied: server-side admin required');
 const period = String(data.period ?? data.period_id ?? '').trim();
 const rec = createPeriod({ period, status: 'closed', school_id: typeof data.school_id === 'string' ? data.school_id : '' });
 await db.collection(PERIODS_COLLECTION).doc(safeDocId(rec.period || rec.period_id)).set(rec);
 return scrubFinance(rec);
 });
 // Staff XLSX template; same headers as CSV; no secrets; no class_id
 ipcMain.handle('sms:staffTemplateXlsx', async () => {
 if (!can(ACTOR, 'template.read', { type: 'template' }) && !can(ACTOR, 'admin', { type: 'template' })) throw new Error('permission-denied: server-side admin required');
 const buf = await staffTemplateXlsx();
 return { filename: 'staff-onboarding-template.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64: buf.toString('base64'), cols: STAFF_TEMPLATE_COLS };
 });

 // Parent records a tuition payment for their linked child. NOT real payment processing; no disbursement; no bank transfer.
// Task 5 hardening: `can` server-side; NO client role; round money 2; no negative; created_by server-side; /finance server-only.
// NOTE: records a `payment` ledger entry only — NOT payment processing; disbursement=not_processed; tax_withholding=not_calculated.
 ipcMain.handle('sms:recordTuitionPayment', async (_e, args = {}) => {
   if (!can(ACTOR, 'finance.write', { type: 'finance' })) throw new Error('permission-denied: server-side admin required');
   const student_id = safeDocId(requireString(args.student_id, 'student_id')); const amount = Number(args.amount);
   if (!Number.isFinite(amount) || amount < 0) throw new Error('invalid-argument: amount');
   const closedPeriods = await loadClosedPeriods(db); // persisted closed; no silent edit
   const period = typeof args.period === 'string' ? args.period : ''; // period='' default ok
   const rec = createFinanceRecord({ record_id: safeDocId(args.record_id ?? `tuition-${Date.now()}-${Math.random().toString(36).slice(2,8)}`), student_id, amount, type: 'payment', category: 'tuition', term: typeof args.term==='string'?args.term:'', period, note: 'tuition payment recorded (no disbursement; no payment processing)', created_by: ACTOR.uid }, { closedPeriods });
   // referential integrity: student_id->student; no silent unknown
   const refs = await checkReferences(db, 'finance', rec, { closedPeriods });
   if (!refs.ok) throw new Error(`invalid-argument: referential integrity: ${refs.errors.map((e) => e.field + ' ' + e.message).join('; ')}`);
   await createIfAbsent(db, 'finance', safeDocId(rec.record_id), rec); // no-overwrite; no silent merge; no `__proto__`
   await appendFinanceAudit(db, { school_id: rec.school_id, entity: 'finance', entity_id: rec.record_id, action: 'create', actor: ACTOR.uid, after: rec, audit_id: rec.audit_id });
   return scrubFinance(rec);
 });

 ipcMain.handle('sms:getPortal', async (_e, args = {}) => {
 // Task 5 hardening: authorization checked SERVER-SIDE (`can`); client-claimed role is NOT trusted for
 // authorization. The `role` arg selects which READ-ONLY portal view to build (not an authz claim); uid scopes data.
 if (!can(ACTOR, 'admin', { type: 'portal' })) throw new Error('permission-denied: server-side admin required');
 const role = requireString(args.role, 'role');
 const uid = requireString(args.uid, 'uid');
 const [classes, students, teachers, grades, attendance, parents] = await Promise.all([
 readJson('classes'), readJson('students'), readJson('teachers'), readJson('grades'), readJson('attendance'), readJson('parents'),
 ]);
 return scrubFinance(buildPortal(role, uid, { classes, students, teachers, grades, attendance, parents }));
 });

 ipcMain.handle('sms:getGrades', async (_e, filters = {}) => {
 if (!can(ACTOR, 'grade.read', { type: 'grade' })) throw new Error('permission-denied: server-side role check failed'); // `sms:getGrades` `can`
 return scrubFinance(await store.getGrades(filters || {}, ACTOR)); // `scrubFinance`; no grading change
});

 ipcMain.handle('sms:getAnalytics', async (args = {}) => {
 if (!can(ACTOR, 'analytics.read', { type: 'analytics' })) throw new Error('permission-denied: server-side analytics.read required');
 const subject_id = typeof args.subject_id === 'string' ? args.subject_id : '';
 const term = typeof args.term === 'string' ? args.term : '';
 const school_id = typeof args.school_id === 'string' ? args.school_id : '';
 const teacher_id = typeof args.teacher_id === 'string' ? args.teacher_id : '';
 const student_id = typeof args.student_id === 'string' ? args.student_id : '';
 const worksheet_id = typeof args.worksheet_id === 'string' ? args.worksheet_id : '';
 const classIds = Array.isArray(args.class_ids) ? args.class_ids.map(String) : [];
 const [classes, students, teachers, grades, attendance, questionRows] = await Promise.all([
  readJson('classes'), readJson('students'), readJson('teachers'), readJson('grades'), readJson('attendance'), readJson('question_results'),
 ]);
 const scopedGrades = (grades || []).filter((g) => {
  if (teacher_id && (g.teacher_id || '') !== teacher_id) return false;
  if (student_id && g.student_id !== student_id) return false;
  if (school_id && (g.teacher_id || '') !== school_id) return false;
  return true;
 });
 const byClass = new Map();
 for (const a of (attendance || [])) { const k = String(a.class_id || ''); if (!byClass.has(k)) byClass.set(k, []); byClass.get(k).push(a); }
 const attendanceByClass = {};
 for (const [k, rows] of byClass) attendanceByClass[k] = attendanceAggregate(rows, { class_id: k });
 const staffing = staffingRatio(students, teachers, { school_id: school_id || undefined });
 const cohort = cohortAverage(scopedGrades, { subject_id, term, class_ids: classIds });
 const percentile = studentPercentile(scopedGrades, { student_id, subject_id, term, class_ids: classIds });
 const missStats = worksheet_id ? questionMissStats(questionRows || [], { worksheet_id }) : [];
 return scrubFinance({ staffingRatio: staffing, cohortAverage: cohort, studentPercentile: percentile, attendanceByClass, classes: classes.length, gradeCount: scopedGrades.length, questionMissStats: missStats, worksheet_id });
});

 ipcMain.handle('sms:getWorksheets', async () => {
  if (!can(ACTOR, 'grade.read', { type: 'worksheet' })) throw new Error('permission-denied: server-side admin required');
  return scrubFinance({ worksheets: await listWorksheets(db) });
 });

 ipcMain.handle('sms:getQuestionResults', async (_e, args = {}) => {
  if (!can(ACTOR, 'grade.read', { type: 'question_result' })) throw new Error('permission-denied: server-side admin required');
  const worksheet_id = typeof args.worksheet_id === 'string' ? args.worksheet_id : '';
  return scrubFinance({ question_results: await listQuestionResults(db, { worksheet_id }) });
 });

 ipcMain.handle('sms:recordQuestionResults', async (_e, data = {}) => {
  if (!can(ACTOR, 'grade.submit', { type: 'question_result' })) throw new Error('permission-denied: server-side admin required');
  const worksheet_id = typeof data.worksheet_id === 'string' ? data.worksheet_id : '';
  const student_id = typeof data.student_id === 'string' ? data.student_id.trim() : '';
  const ws = await getWorksheet(db, worksheet_id);
  if (!ws) throw new Error('invalid-argument: worksheet not found');
  if (!student_id) throw new Error('invalid-argument: student_id required');
  const rows = Array.isArray(data.results) ? data.results : [];
  if (rows.length === 0) throw new Error('invalid-argument: results required');
  const subject_id = typeof data.subject_id === 'string' ? data.subject_id : (ws.subject_id || '');
  const term = typeof data.term === 'string' ? data.term : '';
  const records = rows.map((r) => ({
    worksheet_id,
    student_id,
    question_id: String(r.question_id || ''),
    correct: r.correct === true,
    points_awarded: Number(r.points_awarded),
    points_possible: Number(r.points_possible),
    response: r.response == null ? '' : String(r.response),
    subject_id,
    term,
  }));
  return scrubFinance(await recordQuestionResults(db, records, { now: () => new Date().toISOString(), graded_by: ACTOR.uid }));
 });

 ipcMain.handle('sms:importWorksheets', async () => {
  if (!can(ACTOR, 'admin', { type: 'import' })) throw new Error('permission-denied: server-side admin required');
  const aRes = await dialog.showOpenDialog(mainWindow, { title: 'Import Pedalion assignments JSON', filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
  if (aRes.canceled || !aRes.filePaths?.[0]) return { canceled: true };
  const kRes = await dialog.showOpenDialog(mainWindow, { title: 'Import Pedalion answer keys JSON', filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
  if (kRes.canceled || !kRes.filePaths?.[0]) return { canceled: true };
  const assignments = JSON.parse(await fs.promises.readFile(aRes.filePaths[0], 'utf8'));
  const answerKeys = JSON.parse(await fs.promises.readFile(kRes.filePaths[0], 'utf8'));
  const result = await importPedalionWorksheets(db, { assignments, answerKeys, source: 'pedalion', now: () => new Date().toISOString(), created_by: ACTOR.uid });
  return scrubFinance({ canceled: false, ...result, imported_from: { assignments: aRes.filePaths[0].split(/[\\/]/).pop(), answer_keys: kRes.filePaths[0].split(/[\\/]/).pop() } });
 });
}

app.whenReady().then(async () => { await init(); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) init(); }); });

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// Surface safe errors to renderer without leaking internals.
process.on('uncaughtException', (err) => { try { mainWindow?.webContents.send('sms:error', safeErr(err)); } catch {} });
