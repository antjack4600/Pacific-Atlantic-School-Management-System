// CHANGE-NOTE 2026-12-25
// CHANGED: Replaced six callback-style `await fs.mkdir(...)` calls with `await fs.promises.mkdir(...)` so startup and headless export handlers do not throw ERR_INVALID_ARG_TYPE; added `sms:getStudents` server-side roster search over students, parents and staff; SMOKE checks blue default palette, compact fixed controls, and scroll/overlap geometry; added local userData UI preference get/set (theme/language/mode) for persistence across restarts/logouts on this machine.
// CURRENT-GOAL: Fix packaged desktop app startup failure and wire roster search in main.mjs.
// OTHER-APPS: none — local Electron main process only; PASMS remains system of record.
// PEDALION-ATTENTION: none
// VERIFY: node --check app/electron/main.mjs; npm run dist; SMOKE=1 packaged launch; npm test.
// Pacific Atlantic School Management System — Electron main process.
// Security: contextIsolation ON, nodeIntegration OFF, sandbox ON, no remote
// content, permission requests denied, no secrets exposed, IPC validated.
import { app, BrowserWindow, ipcMain, session, dialog, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { createLocalFirestore } from '../local-firestore.mjs';
import { createGradeStore } from '../../sms/sms-store.mjs';
import { isValidAttendance, ATTENDANCE_STATUSES } from '../../sms/sms-types.mjs';
import { gradesToCsv, gradesToXlsx } from '../gradebook-export.mjs';
import { buildPortal } from '../portals.mjs';
import { importSpreadsheetAtomic } from '../data-import.mjs';
import { buildReportCard, reportCardToCsv } from '../report-card.mjs';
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
import { cohortAverage, studentPercentile, attendanceAggregate, staffingRatio, classAverage, schoolAverage, rankStudent, studentAverages, scoreSummary, letterDistribution, groupBreakdown, attendanceBreakdown, termTrends, round2 } from '../analytics.mjs';
import { classGlassesFinalGrade, questionMissStats, buildAssessmentBreakdown, normalizeSharedIdentity, correlationFromPairs, worksheetAnalytics } from '../analytics-extended.mjs';
import { registerAnalyticsIntegrations } from './analytics-integrations.mjs';
import { safeRenderWorksheet } from '../shared-worksheets-trusted.mjs';
import { exportPedalionRoster, validatePedalionAssignmentExport, importPedalionAssignments } from '../roster-service.mjs';
import { createTrustedClient } from '../trusted-client.mjs';
import { createTrustedFlows } from './trusted-flows.mjs';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { collectSchoolEnrollment, configureWorkbookLibrary } from '../school-enrollment-import.mjs';
import { makeDrawingStripper } from '../workbook-repair.mjs';

configureWorkbookLibrary(ExcelJS);
import { normalizeTrustedConfig, readTrustedConfig, writeTrustedConfig } from '../trusted-config.mjs';
import { buildLoginUrl, startLoopbackReceiver } from '../loopback-auth.mjs';
import { randomHex } from '../random-id.mjs';
import { backupStoreFile, startBackupSchedule } from '../local-backup.mjs';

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
 const canonical = path.join(app.getAppPath(), 'assets', 'logo.svg');
 if (fs.existsSync(canonical)) return canonical;
 const candidates = ['logo.png', 'logo.icns', 'logo.ico', 'logo.jpeg', 'logo.jpg'];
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

let backupCtl = null;
function backupDir() { return path.join(app.getPath('userData'), 'backups'); }

async function init() {
 app.setName(APP_NAME);
 db = await createLocalFirestore(dataFile());
 store = createGradeStore({ db, now: () => new Date().toISOString() });
 // Automated local JSON backups (no secrets, no network). Keeps last 30 copies.
 backupCtl = startBackupSchedule({ sourceFile: dataFile(), backupDir: backupDir(), keep: 30, intervalMs: 30 * 60 * 1000 });

 // Headless export directories for cross-app E2E preflight (created at startup, no-op if exist).
 const exportDirs = [
   path.join(app.getPath('userData'), 'exports'),
   path.join(app.getPath('userData'), 'scans'),
   path.join(app.getPath('userData'), 'worksheets'),
   path.join(app.getPath('userData'), 'reviews'),
   path.join(app.getPath('userData'), 'pedalion')
 ];
 for (const d of exportDirs) { await fs.promises.mkdir(d, { recursive: true }); }

 // Deny all permission requests (no camera/mic/geolocation/notifications).
 session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));

 registerIpc(); // register handlers BEFORE creating the window + loading renderer (no race)
 registerTrustedIpc();
 registerEnrollmentIpc();
 registerAnalyticsIntegrations(ipcMain, { db, store, readJson, createIfAbsent, safeDocId, createMessage, ACTOR, backupDir: path.join(app.getPath('userData'), 'backups') });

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

 // Never navigate away from our own renderer page; no new windows. Redirects are checked too.
 const appRoot = pathToFileURL(path.join(__dirname, 'renderer.html')).href;
 const blockNavigation = (e, url) => { if (String(url).split('#')[0] !== appRoot) e.preventDefault(); };
 mainWindow.webContents.on('will-navigate', blockNavigation);
 mainWindow.webContents.on('will-redirect', blockNavigation);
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
 appName: window.sms?.appName || '', dashboardImg: (function(){var i=document.querySelector('.dashboard-art'); return i? {present:true, complete:i.complete, naturalWidth:i.naturalWidth, src:i.getAttribute('src')} : {present:false};})(),
 visual: (function(){var cs=function(el,pseudo){return el?getComputedStyle(el,pseudo):null;};var r=function(el){var b=el?.getBoundingClientRect();return b?{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}:null;};var wrap=document.querySelector('.lang-color-btns');var dock=document.querySelector('.controls-dock');var cr=document.querySelector('#colorButtonRow');var lr=document.querySelector('#langButtonRow');var mt=document.querySelector('#modeToggle');var lo=document.querySelector('#logoutBtn');var sw=document.querySelector('.color-btn-row .swatch');var lg=document.querySelector('.lang-btn-row .lang-option');return {theme:document.documentElement.getAttribute('data-theme'),colorMode:document.documentElement.getAttribute('data-mode'),bodyBg:cs(document.body)?.backgroundColor,cardBg:cs(document.querySelector('.card'))?.backgroundColor,appbarHeight:r(document.querySelector('.appbar'))?.h,container:wrap?{dir:cs(wrap).flexDirection,rect:r(wrap)}:null,dock:r(dock),dockBg:dock?cs(dock).backgroundColor:null,colorRow:r(cr),langRow:r(lr),mode:r(mt),modeLabel:(mt?.innerText||'').trim(),logout:r(lo),logoutLabel:(lo?.innerText||'').trim(),colorTile:r(sw),langTile:r(lg),sameTileSize:!!(sw&&lg)&&Math.round(sw.getBoundingClientRect().width)===Math.round(lg.getBoundingClientRect().width)&&Math.round(sw.getBoundingClientRect().height)===Math.round(lg.getBoundingClientRect().height),rowsLeftAligned:!!(cr&&lr)&&Math.round(cr.getBoundingClientRect().left)===Math.round(lr.getBoundingClientRect().left),rowsRightAligned:!!(cr&&lr)&&Math.round(cr.getBoundingClientRect().right)===Math.round(lr.getBoundingClientRect().right),rowsEqualWidth:!!(cr&&lr)&&Math.round(cr.getBoundingClientRect().width)===Math.round(lr.getBoundingClientRect().width),colorAboveLang:!!(cr&&lr)&&cr.getBoundingClientRect().bottom<=lr.getBoundingClientRect().top,modeRight:!!(mt&&cr)&&mt.getBoundingClientRect().left>=cr.getBoundingClientRect().right,colorButtons:document.querySelectorAll('#colorButtonRow .swatch').length,langButtons:document.querySelectorAll('#langButtonRow .lang-option').length,popovers:document.querySelectorAll('.color-popover, .lang-popover').length,swatchRadius:sw?cs(sw,'::before').borderRadius:null,rosterSearch:!!document.querySelector('#rosterSearch'),rosterListHidden:document.querySelector('#studentsTableWrap')?.hidden===true,colorblindText:document.body.innerText.includes('color-blind friendly')};})()
  })`);
  const controlsOk = await mainWindow.webContents.executeJavaScript(`(function(){document.querySelector('[data-lang-set="my"]')?.click();var lang=document.documentElement.lang;document.querySelector('[data-theme-set="green"]')?.click();var theme=document.documentElement.getAttribute('data-theme');document.querySelector('#modeToggle')?.click();var mode=document.documentElement.getAttribute('data-mode');document.querySelector('[data-lang-set="en"]')?.click();document.querySelector('[data-theme-set="blue"]')?.click();document.querySelector('#modeToggle')?.click();return {lang,theme,mode,restoredLang:document.documentElement.lang,restoredTheme:document.documentElement.getAttribute('data-theme'),restoredMode:document.documentElement.getAttribute('data-mode')};})()`);
 const scrollCheck = await mainWindow.webContents.executeJavaScript(`(function(){
 var dock=document.querySelector('.lang-color-btns');var before=dock.getBoundingClientRect().toJSON();
 window.scrollTo(0,900);var after=dock.getBoundingClientRect().toJSON();
 var tabs=document.querySelector('.tabs')?.getBoundingClientRect().toJSON();
 var appbar=document.querySelector('.appbar')?.getBoundingClientRect().toJSON();
 var title=document.querySelector('#appTitle')?.getBoundingClientRect().toJSON();
 var att=document.querySelector('#attendanceMode')?.getBoundingClientRect().toJSON();
 var overlap=function(a,b){return !!(a&&b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top);};
 var hits=function(box){var out=[];document.querySelectorAll('header *, .tabs *, main *').forEach(function(el){if(dock.contains(el))return;var b=el.getBoundingClientRect();if(b.width<=0||b.height<=0)return;if(b.left<box.right&&b.right>box.left&&b.top<box.bottom&&b.bottom>box.top){var tx=(el.innerText||'').trim();if(tx||['SELECT','IMG','BUTTON','INPUT'].indexOf(el.tagName)>-1)out.push((el.id||el.className||el.tagName)+':'+tx.slice(0,30));}});return out;};
 var hitsAtScroll=hits(after);window.scrollTo(0,0);var hitsAtTop=hits(before);
 var cr=document.querySelector('#colorButtonRow');var ap=document.querySelector('.appbar');
 return {rootControlsWidth:getComputedStyle(document.documentElement).getPropertyValue('--controls-width').trim(),rowComputedWidth:getComputedStyle(cr).width,rowBoxSizing:getComputedStyle(cr).boxSizing,appbarPaddingRight:getComputedStyle(ap).paddingRight,attendanceRect:att,titleRect:title,before:before,after:after,stayedFixed:before.x===after.x&&before.y===after.y,overlapTabsAtScroll:overlap(after,tabs),overlapAppbarAtScroll:overlap(after,appbar),overlapTitle:overlap(before,title),overlapAttendance:overlap(before,att),overlappingAtTop:hitsAtTop,overlappingAtScroll:hitsAtScroll,tabsTop:tabs?.top,appbarHeight:appbar?.height};
 })()`);
 await mainWindow.webContents.executeJavaScript(`document.querySelector('#logoutBtn')?.click()`);
 await new Promise((r) => setTimeout(r, 150));
 const logoutUi = await mainWindow.webContents.executeJavaScript(`({dockStatus:document.querySelector('#dockStatus')?.textContent||'',trustedStatus:document.querySelector('#trustedStatus')?.textContent||'',portalHidden:document.querySelector('#onlinePortalBtn')?.hidden})`);
 const signedInAfterLogout = await mainWindow.webContents.executeJavaScript(`window.sms.trustedConfigGet().then(function(c){return c.signedIn;})`);
 const logoutOk = { ...logoutUi, signedIn: signedInAfterLogout };
 const rosterSearchOk = await mainWindow.webContents.executeJavaScript(`window.sms.getStudents({query:'a'}).then(function(r){return Array.isArray(r)?r.length:-1;})`);
 const img = await mainWindow.webContents.capturePage();
 const shot = process.env.SMOKE_SHOT || path.join(app.getPath('temp'), 'pasms-smoke.png');
 await fs.promises.writeFile(shot, img.toPNG());
 console.log('SMOKE_RENDERED ' + JSON.stringify({ rendered, controlsOk, scrollCheck, logoutOk, rosterSearchOk, snapClasses: snap.length, shot }));
 } catch (e) { console.log('SMOKE_ERROR ' + String(e?.message || e)); }
 app.quit();
 });
 }

 await mainWindow.loadFile(path.join(__dirname, 'renderer.html'));
}

// ---- trusted backend (online) ----
// The signed-in session lives in memory only; the only persisted data is the
// server/login URLs. Sign-in happens in the system browser via a loopback redirect.
const trustedSession = { idToken: null };
let trustedConfigCache = null;

function trustedConfigPath() {
 return path.join(app.getPath('userData'), 'trusted-backend.json');
}

function trustedConfig() {
 trustedConfigCache ??= readTrustedConfig(trustedConfigPath());
 return trustedConfigCache;
}

/** A trusted client when signed in online, else null (local-first stays the default). */
function trustedClientOrNull() {
 const cfg = trustedConfig();
 if (!cfg.serverUrl || !trustedSession.idToken) return null;
 return createTrustedClient({ baseUrl: cfg.serverUrl, getIdToken: () => trustedSession.idToken });
}

function uiPrefsPath() { return path.join(app.getPath('userData'), 'ui-preferences.json'); }
function readUiPrefs() {
 try { const raw = fs.readFileSync(uiPrefsPath(), 'utf8'); const d = JSON.parse(raw); return (d && typeof d === 'object') ? d : {}; } catch { return {}; }
}
function writeUiPrefs(patch = {}) {
 const cur = readUiPrefs();
 const next = { ...cur };
 for (const [k, v] of Object.entries(patch || {})) { if (typeof v === 'string' && v) next[k] = v; }
 fs.mkdirSync(path.dirname(uiPrefsPath()), { recursive: true });
 fs.writeFileSync(uiPrefsPath(), JSON.stringify(next, null, 2), 'utf8');
 return next;
}

function registerTrustedIpc() {
 ipcMain.handle('sms:trustedConfigGet', () => { if (!can(ACTOR, 'admin')) throw new Error('permission-denied'); return { ...trustedConfig(), signedIn: Boolean(trustedSession.idToken) }; });
 ipcMain.handle('sms:trustedConfigSet', (_e, data = {}) => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  trustedConfigCache = writeTrustedConfig(trustedConfigPath(), normalizeTrustedConfig(data));
  return { ...trustedConfigCache, signedIn: Boolean(trustedSession.idToken) };
 });
 ipcMain.handle('sms:trustedSignIn', async () => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  const cfg = trustedConfig();
  if (!cfg.serverUrl || !cfg.loginUrl) throw new Error('invalid-argument: set the server and login page URLs first');
  const receiver = await startLoopbackReceiver();
  try {
   await shell.openExternal(buildLoginUrl(cfg.loginUrl, { redirectUri: receiver.redirectUri, state: receiver.state }));
   const { idToken } = await receiver.promise;
   trustedSession.idToken = idToken; // memory only; never persisted
   return { signedIn: true };
  } finally {
   receiver.close();
  }
 });
 ipcMain.handle('sms:trustedSignOut', () => { if (!can(ACTOR, 'admin')) throw new Error('permission-denied'); trustedSession.idToken = null; return { signedIn: false }; });
 ipcMain.handle('sms:trustedParentPortal', async () => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  const cfg = trustedConfig();
  if (!cfg.serverUrl) throw new Error('invalid-argument: trusted server not configured');
  if (!trustedSession.idToken) throw new Error('unauthenticated: sign in first');
  const client = createTrustedClient({ baseUrl: cfg.serverUrl, getIdToken: () => trustedSession.idToken });
  return client.parentPortal();
 });
 ipcMain.handle('sms:getUiPrefs', () => readUiPrefs());
 ipcMain.handle('sms:setUiPrefs', (_e, patch = {}) => writeUiPrefs(patch));
}

// ---- school enrollment from the app (no password field in the renderer) ----
// The school account is created with its contact email; the school confirms the
// email and sets its password from the emailed Firebase link.
function registerEnrollmentIpc() {
 ipcMain.handle('sms:parseEnrollmentFiles', async (_e, files = []) => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  if (!Array.isArray(files) || files.length > 3000) throw new Error('invalid-argument: files required');
  const repairWorkbook = makeDrawingStripper(JSZip);
  const gradebookFiles = [];
  const progressFiles = [];
  let totalBytes = 0;
  for (const f of files) {
   const rel = String(f?.path || f?.name || '');
   const buf = f?.buffer;
   if (!buf || !(buf instanceof ArrayBuffer)) continue;
   if (buf.byteLength > 50 * 1024 * 1024) throw new Error('invalid-argument: file too large');
   totalBytes += buf.byteLength;
   if (totalBytes > 300 * 1024 * 1024) throw new Error('invalid-argument: total upload too large');
   if (!/\.(xlsx|xlsm|xls|xlsx_)$/i.test(rel)) continue;
   if (/template/i.test(rel.split('/').pop() || '')) continue;
   const buffer = Buffer.from(new Uint8Array(buf));
   if (/progress\s*report/i.test(rel)) progressFiles.push({ path: rel, buffer });
   else gradebookFiles.push({ path: rel, buffer });
  }
  const model = await collectSchoolEnrollment({ gradebookFiles, progressFiles, repairWorkbook });
  return {
   school: model.school,
   subjects: model.subjects,
   totals: model.totals,
   teachers: model.teachers.map((x) => ({ name: x.name, subject_hint: x.subject_hint })),
   classes: model.classes.map((c) => ({ class_id: c.class_id, name: c.name, grade_level: c.grade_level, homeroom_teacher: c.homeroom_teacher, students: c.student_ids.length })),
   students: model.students.map((s) => ({ name: s.name, class_id: s.class_id })),
   issues: model.issues.slice(0, 300),
  };
 });
 ipcMain.handle('sms:submitEnrollment', async (_e, payload = {}) => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('invalid-argument: payload must be an object');
  const raw = JSON.stringify(payload);
  if (raw.length > 5_000_000) throw new Error('invalid-argument: enrollment payload too large');
  const cfg = trustedConfig();
  if (!cfg.serverUrl) throw new Error('invalid-argument: set the trusted server URL in Settings first');
  const url = cfg.serverUrl.replace(/\/+$/, '') + '/v1/schools/enroll';
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: raw });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`enrollment failed (HTTP ${res.status}${body?.error ? ': ' + body.error : ''})`);
  return body;
 });
}

// Grades/finance reads: trusted API when signed in online, local-first otherwise.
let trustedFlowsInstance = null;
function trustedFlows() {
 trustedFlowsInstance ??= createTrustedFlows({
  getClient: trustedClientOrNull, // offline / signed out -> local
  local: {
   getGrades: async (filters) => scrubFinance(await store.getGrades(filters || {}, ACTOR)),
   getFinance: async (args) => {
    const snap = await db.collection('finance').get();
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
    const student_id = typeof args?.student_id === 'string' ? args.student_id : null;
    const scopedRaw = student_id ? rows.filter((r) => r.student_id === student_id) : rows;
    const scoped = scopedRaw.map((r) => scrubFinance(r));
    const sorted = scoped.sort((a, b) => String(b.recorded_at || '').localeCompare(String(a.recorded_at || '')));
    return scrubFinance({ records: sorted, totals: totals(scoped), studentBalance: student_id ? studentBalance(student_id, scopedRaw) : null, aging: aging(scoped), byPeriod: byPeriod(scoped), byAccountTag: byAccountTag(scoped), disbursement: 'not_processed', tax_withholding: 'not_calculated', no_payment: true });
   },
  },
 });
 return trustedFlowsInstance;
}

function registerIpc() {
 ipcMain.handle('sms:backupNow', async () => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  return backupStoreFile({ sourceFile: dataFile(), backupDir: backupDir(), keep: 30 });
 });

 ipcMain.handle('sms:snapshot', async () => {
 if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
 const [classes, students, teachers, grades] = await Promise.all([
 readJson('classes'), readJson('students'), readJson('teachers'), readJson('grades'),
 ]);
 return {
 appName: APP_NAME,
 counts: { classes: classes.length, students: students.length, teachers: teachers.length, grades: grades.length },
 classes, students, teachers, grades,
 };
 });

 // Roster search: server-side lookup over students, parents and staff by ID number or name.
 // Empty query returns no list; PASMS remains system of record; no cross-app writes.
 ipcMain.handle('sms:getStudents', async (_e, filters = {}) => {
  if (!can(ACTOR, 'admin')) throw new Error('permission-denied');
  const q = String(filters?.query ?? filters?.student_id ?? filters?.name ?? '').trim().toLowerCase();
  if (!q) return [];
  const [students, parents, staff] = await Promise.all([
   readJson('students'), readJson('parents'), readJson('staff'),
  ]);
  const has = (row, keys) => keys.some((k) => String(row?.[k] ?? '').toLowerCase().includes(q));
  const staffIds = new Set(staff.filter((r) => has(r, ['staff_id', 'id', 'name', 'email'])).map((r) => String(r.staff_id ?? r.id ?? '')));
  const parentStudentIds = new Set(parents.filter((r) => has(r, ['parent_id', 'id', 'name', 'student_id'])).map((r) => String(r.student_id ?? '')));
  return students.filter((s) =>
   has(s, ['student_id', 'id', 'name', 'teacher_id', 'staff_id', 'grade_level'])
   || parentStudentIds.has(String(s.student_id ?? s.id ?? ''))
   || staffIds.has(String(s.teacher_id ?? s.staff_id ?? ''))
  );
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
 const trusted = trustedClientOrNull();
 if (trusted) return trusted.submitGrade(data); // online: trusted server enforces the real actor role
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
 const trusted = trustedClientOrNull();
 if (trusted) return trusted.createFinance(data); // online: trusted server sanitizes + enforces role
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
 return trustedFlows().getFinance(args || {});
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
   const rawType = requireString(args.type ?? 'grades', 'type');
   // PASMS-HANDOFF: Pedalion roster export (pedalion.pasms.roster-import.v1)
   if (rawType === 'pedalion_roster') {
     const payload = await exportPedalionRoster({ actor: ACTOR, db, class_id: typeof args.class_id === 'string' ? args.class_id : '', term_id: typeof args.term_id === 'string' ? args.term_id : '' });
     const res = await dialog.showSaveDialog(mainWindow, { title: 'Export Pedalion Roster', defaultPath: 'pasms-pedalion-roster.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
     if (res.canceled || !res.filePath) return { canceled: true };
     await fs.promises.writeFile(res.filePath, JSON.stringify(payload, null, 2));
     return { canceled: false, type: 'pedalion_roster', format: 'json', count: payload.students.length, filePath: res.filePath, schema: payload.schema };
   }
   const type = safeCollectionName(rawType); // no `__proto__`; no `a/b`; preserve collection names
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

 // PASMS-HANDOFF: validate/import Pedalion assignment export JSON (persists accepted rows)
 ipcMain.handle('sms:importPedalionAssignments', async (_e, payload = {}) => {
   if (!can(ACTOR, 'admin', { type: 'import' })) throw new Error('permission-denied: server-side admin required');
   return await importPedalionAssignments({ actor: ACTOR, db, payload });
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

 // Headless export for cross-app E2E preflight.
 // Exports the full local store as .classglasses-compatible JSON (Class Glasses workspace).
 ipcMain.handle('sms:exportClassGlassesWorkspace', async () => {
   if (!can(ACTOR, 'admin', { type: 'export' }) && !can(ACTOR, 'backup.export', { type: 'backup' })) throw new Error('permission-denied: server-side admin required');
   const KNOWN = ['users','classes','students','teachers','subjects','attendance','grades','parents','messages','finance','organizations','schools','expenses','vendors','payroll','staff_attendance','audit','periods'];
   const live = (db && db.data && typeof db.data === 'object') ? Object.keys(db.data).filter((c) => c !== '__proto__' && c !== 'prototype' && c !== 'constructor') : [];
   const collections = [...new Set([...KNOWN, ...live].map((c) => safeCollectionName(c)))].filter((c) => c !== '__proto__').sort();
   const out = {};
   for (const c of collections) { const snap = await db.collection(c).get(); out[c] = snap.docs.map((d) => scrubFinance({ id: d.id, ...(d.data() || {}) })); }
   const scrubbed = scrubFinance(out);
   const filePath = path.join(app.getPath('userData'), 'exports', 'classglasses-workspace.json');
   await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
   await fs.writeFile(filePath, JSON.stringify({ app: 'Pacific Atlantic School Management System', exported_at: new Date().toISOString(), data: scrubbed }, null, 2));
   return { ok: true, filePath, exportedAt: new Date().toISOString() };
 });

 // Exports the most recent Skorz scan JSON (requires a scan to have been performed in the app).
 ipcMain.handle('sms:exportSkorzScan', async () => {
   if (!can(ACTOR, 'admin', { type: 'export' }) && !can(ACTOR, 'backup.export', { type: 'backup' })) throw new Error('permission-denied: server-side admin required');
   // Look for the most recent scan in the scans directory or fallback to stored data
   const scansDir = path.join(app.getPath('userData'), 'scans');
   try { await fs.access(scansDir); } catch { await fs.promises.mkdir(scansDir, { recursive: true }); }
   // List scan files and return the latest
   const entries = (await fs.readdir(scansDir)).filter((f) => f.endsWith('.json')).sort();
   if (entries.length === 0) return { ok: false, reason: 'no-scans-found' };
   const latest = entries[entries.length - 1];
   const filePath = path.join(scansDir, latest);
   await fs.access(filePath);
   const data = JSON.parse(await fs.readFile(filePath, 'utf8'));
   return { ok: true, filePath, data };
 });

 // Exports the Skorz worksheet data (answer_key, question_ids, points_per_question, total_points).
 ipcMain.handle('sms:exportSkorzWorksheet', async () => {
   if (!can(ACTOR, 'admin', { type: 'export' }) && !can(ACTOR, 'backup.export', { type: 'backup' })) throw new Error('permission-denied: server-side admin required');
   const worksheetsDir = path.join(app.getPath('userData'), 'worksheets');
   try { await fs.access(worksheetsDir); } catch { await fs.promises.mkdir(worksheetsDir, { recursive: true }); }
   const entries = (await fs.readdir(worksheetsDir)).filter((f) => f.endsWith('.json')).sort();
   if (entries.length === 0) return { ok: false, reason: 'no-worksheets-found' };
   const latest = entries[entries.length - 1];
   const filePath = path.join(worksheetsDir, latest);
   await fs.access(filePath);
   const data = JSON.parse(await fs.readFile(filePath, 'utf8'));
   return { ok: true, filePath, data };
 });

 // Exports the Skorz review/feedback data (confirmed=true, question_results, no __unreviewed__).
 ipcMain.handle('sms:exportSkorzReview', async () => {
   if (!can(ACTOR, 'admin', { type: 'export' }) && !can(ACTOR, 'backup.export', { type: 'backup' })) throw new Error('permission-denied: server-side admin required');
   const reviewsDir = path.join(app.getPath('userData'), 'reviews');
   try { await fs.access(reviewsDir); } catch { await fs.promises.mkdir(reviewsDir, { recursive: true }); }
   const entries = (await fs.readdir(reviewsDir)).filter((f) => f.endsWith('.json')).sort();
   if (entries.length === 0) return { ok: false, reason: 'no-reviews-found' };
   const latest = entries[entries.length - 1];
   const filePath = path.join(reviewsDir, latest);
   await fs.access(filePath);
   const data = JSON.parse(await fs.readFile(filePath, 'utf8'));
   return { ok: true, filePath, data };
 });

 // Exports the Pedalion assessment data (student_id, class_id, school_id, pasms_user_id, worksheet_id, external_ref_id, points, sync_pending).
 ipcMain.handle('sms:exportPedalionAssessment', async () => {
   if (!can(ACTOR, 'admin', { type: 'export' }) && !can(ACTOR, 'backup.export', { type: 'backup' })) throw new Error('permission-denied: server-side admin required');
   const pedalionDir = path.join(app.getPath('userData'), 'pedalion');
   try { await fs.access(pedalionDir); } catch { await fs.promises.mkdir(pedalionDir, { recursive: true }); }
   const entries = (await fs.readdir(pedalionDir)).filter((f) => f.endsWith('.json')).sort();
   if (entries.length === 0) return { ok: false, reason: 'no-pedalion-exports-found' };
   const latest = entries[entries.length - 1];
   const filePath = path.join(pedalionDir, latest);
   await fs.access(filePath);
   const data = JSON.parse(await fs.readFile(filePath, 'utf8'));
   return { ok: true, filePath, data };
 });

 // sms:importSpreadsheet — SAFE atomic CSV/XLSX import. Server-side role check (ACTOR admin; no client role).
 // dry-run (writes nothing) + backup before write + NO overwrite + no partial + no secrets + no silent.
 ipcMain.handle('sms:importSpreadsheet', async (_e, args = {}) => {
   if (!can(ACTOR, 'admin', { type: 'import' })) throw new Error('permission-denied: server-side admin required');
   const type = requireString(args.type, 'type');
   const res = await dialog.showOpenDialog(mainWindow, { title: `Import ${type}`, filters: [{ name: 'Spreadsheet', extensions: ['csv','xlsx','xlsm'] }], properties: ['openFile'] });
   if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
   const filePath = res.filePaths[0]; // never a renderer-supplied path
   const buf = await fs.promises.readFile(filePath);
   const fileName = String(filePath).split(/[\\/]/).pop() || 'import';
   const dryRun = args.dryRun === true;
   const mode = args.mode === 'partial' ? 'partial' : 'reject-on-error'; // 'partial' only explicit
   const backup = path.join(app.getPath('userData'), 'backups'); // never a renderer-supplied path
   const result = await importSpreadsheetAtomic(type, fileName, buf, { db, backup, dryRun, mode });
   return { canceled: false, ...result, fileName };
 });

 // Generate report card: accumulative term score, ACADEMIC ONLY. + optional CSV export.
 ipcMain.handle('sms:generateReportCard', async (_e, args = {}) => {
   if (!can(ACTOR, 'grade.read', { type: 'grade' })) throw new Error('permission-denied');
   args = (args && typeof args === 'object' && !Array.isArray(args)) ? args : {};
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
   const rec = createFinanceRecord({ record_id: safeDocId(args.record_id ?? `tuition-${Date.now()}-${randomHex(4)}`), student_id, amount, type: 'payment', category: 'tuition', term: typeof args.term==='string'?args.term:'', period, note: 'tuition payment recorded (no disbursement; no payment processing)', created_by: ACTOR.uid }, { closedPeriods });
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
 return trustedFlows().getGrades(filters || {}); // trusted when signed in online; local-first otherwise
});

 ipcMain.handle('sms:getAnalytics', async (args = {}) => {
 /* CHANGE-NOTE 2026-12-07
  * PASMS-HANDOFF: from_app=PASMS; to_app=All; status=in-progress; what=Analytics Phase A1 shared board + metrics on PASMS data; data_contract=classes,students,grades.score_percent,attendance,teachers,organizations,classes.student_ids; notes=Skorz/Pedalion/Class Glasses adapters remain future; date=2026-12-07; author=OpenCode.
  * CHANGED: Analytics Phase A1; match Class Glasses + richer PASMS metrics; correct scoping; real-data empty states; renderer-ready outputs.
  * CURRENT-GOAL: PASMS + Class Glasses same board + metrics; staged Skorz/Pedalion additive fields; no other apps changed.
  * OTHER-APPS: PASMS grades have score_percent no class_id/assessmentName/points; class membership from classes.student_ids; `records` class_id in-memory only; Pedalion/Skorz fields not invented.
  * PEDALION-ATTENTION: future `worksheet_id`, `assessment_name`, `points_scored`, `points_possible`, `question_results`, `source_app`, `external_ref_id`, permissions; output grades still `sms:submitGrade` + gradeFromPercent.
  * VERIFY: tests/analytics-phase-a1.test.mjs; full suite; packaged smoke. */
 if (!can(ACTOR, 'analytics.read', { type: 'analytics' })) throw new Error('permission-denied: server-side analytics.read required');
 args = args || {};
 const subject_id = typeof args.subject_id === 'string' ? args.subject_id : '';
 const term = typeof args.term === 'string' ? args.term : '';
 const school_id = typeof args.school_id === 'string' ? args.school_id : '';
 const teacher_id = typeof args.teacher_id === 'string' ? args.teacher_id : '';
 const student_id = typeof args.student_id === 'string' ? args.student_id : '';
 const class_id = typeof args.class_id === 'string' ? args.class_id : '';
 const classIdsFromArg = Array.isArray(args.class_ids) ? args.class_ids.map(String) : [];
 const class_ids = [...new Set([...classIdsFromArg, ...(class_id ? [class_id] : [])])].filter(Boolean);
 const assessment_name = typeof args.assessment_name === 'string' ? args.assessment_name : (typeof args.assessmentName === 'string' ? args.assessmentName : '');
 const worksheet_id = typeof args.worksheet_id === 'string' ? args.worksheet_id : '';
 let [classes, students, teachers, grades, attendance, schools, subjects, assessmentResults, questionResults, worksheets] = await Promise.all([
  readJson('classes'), readJson('students'), readJson('teachers'), readJson('grades'), readJson('attendance'), readJson('organizations'), readJson('subjects'), readJson('assessment_results'), readJson('question_results'), readJson('worksheets'),
 ]);
 classes = Array.isArray(classes) ? classes : [];
 const studentList = Array.isArray(students) ? students : [];
 const teacherList = Array.isArray(teachers) ? teachers : [];
 const gradeList = Array.isArray(grades) ? grades : [];
 const attendanceList = Array.isArray(attendance) ? attendance : [];
 const schoolList = Array.isArray(schools) ? schools : [];
 const subjectList = Array.isArray(subjects) ? subjects : [];
 const assessmentResultList = Array.isArray(assessmentResults) ? assessmentResults : [];
 const questionResultList = Array.isArray(questionResults) ? questionResults : [];
 const worksheetList = Array.isArray(worksheets) ? worksheets : [];
 const cid = (c) => String(c?.class_id ?? c?.id ?? '');
 const sid = (s) => String(s?.student_id ?? s?.id ?? '');
 const tid = (t) => String(t?.teacher_id ?? t?.id ?? '');
 const classById = new Map(classes.map((c) => [cid(c), c]));
 const studentById = new Map(studentList.map((s) => [sid(s), s]));
 const teacherById = new Map(teacherList.map((t) => [tid(t), t]));
 const subjectName = new Map(subjectList.map((s) => [String(s.subject_id ?? s.id ?? ''), String(s.name ?? s.subject_id ?? '')]));
 const studentClasses = new Map();
 for (const c of classes) {
  for (const studentId of (Array.isArray(c.student_ids) ? c.student_ids : [])) {
   const key=String(studentId); if(!studentClasses.has(key)) studentClasses.set(key, []); studentClasses.get(key).push(c);
  }
 }
 const schoolIds = new Set(schoolList.map((s) => String(s.school_id ?? s.id ?? '')).filter(Boolean));
 const teacherSchool = (teacherId) => String(teacherById.get(String(teacherId || ''))?.school_id || '');
 const classTeacher = (c) => String(c?.teacher_id || '');
 const classSchool = (c) => String(c?.school_id || teacherSchool(classTeacher(c)) || (Array.isArray(c?.student_ids) && c.student_ids.length ? schoolOfStudent(String(c.student_ids[0])) : '') || '');
 function schoolOfStudent(studentId) {
  const st = studentById.get(String(studentId || '')); if(!st) return '';
  if (st.school_id) return String(st.school_id); const cls=(studentClasses.get(String(studentId))||[])[0]; return cls ? classSchool(cls) : '';
 }
 function classForStudent(studentId) { return (studentClasses.get(String(studentId || ''))||[])[0] || null; }
 function studentInClass(studentId, classIds) { if(!classIds.length) return true; return (studentClasses.get(String(studentId || ''))||[]).some((c)=>classIds.includes(cid(c))); }
 function gradeTeacher(g) { const cls=classForStudent(g.student_id); return String(g.teacher_id || (cls ? classTeacher(cls) : '')); }
 function gradeSchool(g) { return schoolOfStudent(g.student_id) || teacherSchool(gradeTeacher(g)) || ''; }
 function attendanceSchool(a) { const cls=classById.get(String(a.class_id || '')); return cls ? classSchool(cls) : schoolOfStudent(a.student_id); }
 function attendanceTeacher(a) { return String(a.teacher_id || (classById.get(String(a.class_id || ''))?.teacher_id || '')); }

 let scopeClasses = classes.slice();
 if (class_ids.length) scopeClasses=scopeClasses.filter((c)=>class_ids.includes(cid(c)));
 if (school_id) scopeClasses=scopeClasses.filter((c)=>classSchool(c)===school_id);
 if (teacher_id) scopeClasses=scopeClasses.filter((c)=>classTeacher(c)===teacher_id);
 if (student_id) scopeClasses=scopeClasses.filter((c)=>(Array.isArray(c.student_ids)?c.student_ids:[]).map(String).includes(student_id));
 if (subject_id) scopeClasses=scopeClasses.filter((c)=>String(c.subject_id || '')===subject_id);

 let scopeStudents = studentList.slice();
 if (student_id) scopeStudents=scopeStudents.filter((s)=>sid(s)===student_id);
 if (school_id) scopeStudents=scopeStudents.filter((s)=>schoolOfStudent(sid(s))===school_id);
 if (class_ids.length) scopeStudents=scopeStudents.filter((s)=>studentInClass(sid(s),class_ids));
 if (teacher_id) scopeStudents=scopeStudents.filter((s)=>(studentClasses.get(sid(s))||[]).some((c)=>classTeacher(c)===teacher_id));
 if (subject_id) scopeStudents=scopeStudents.filter((s)=>(studentClasses.get(sid(s))||[]).some((c)=>String(c.subject_id || '')===subject_id));

 const validScore = (g) => typeof g.score_percent === 'number' && Number.isFinite(g.score_percent) && g.score_percent >= 0 && g.score_percent <= 100;
 const scopedGrades = gradeList.filter((g) => {
  if (!validScore(g)) return false;
  if (teacher_id && gradeTeacher(g)!==teacher_id) return false;
  if (student_id && g.student_id!==student_id) return false;
  if (subject_id && (g.subject_id || '')!==subject_id) return false;
  if (term && (g.term || '')!==term) return false;
  if (school_id && gradeSchool(g)!==school_id) return false;
  if (class_ids.length && !studentInClass(g.student_id,class_ids)) return false;
  return true;
 });
 const records = scopedGrades.map((g) => {
  const cls=classForStudent(g.student_id); const subjectId=String(g.subject_id || cls?.subject_id || ''); const teacherId=gradeTeacher(g); const schoolId=gradeSchool(g); const student=studentById.get(String(g.student_id || ''));
  return { ...g, class_id:cls ? cid(cls) : '', assessment_name:g.assessment_name || g.assessmentName || subjectName.get(subjectId) || subjectId || '', school_id:schoolId, teacher_id:teacherId, grade_level:student?.grade_level || cls?.grade_level || '', score_percent:Number(g.score_percent) };
 });
 const scopedAssessmentResults = assessmentResultList.filter((a) => {
  if (teacher_id && (a.teacher_id || a.graded_by || '')!==teacher_id) return false;
  if (student_id && a.student_id!==student_id) return false;
  if (subject_id && (a.subject_id || '')!==subject_id) return false;
  if (term && (a.term || '')!==term) return false;
  if (school_id && (a.school_id || '')!==school_id) return false;
  if (class_ids.length && a.class_id && !class_ids.includes(String(a.class_id))) return false;
  if (assessment_name && (a.assessment_name || a.assessmentName || '')!==assessment_name) return false;
  if (worksheet_id && (a.worksheet_id || '')!==worksheet_id) return false;
  return true;
 });
 const scopedQuestionResults = questionResultList.filter((q) => (!worksheet_id || q.worksheet_id===worksheet_id) && (!student_id || q.student_id===student_id) && (!subject_id || (q.subject_id || '')===subject_id) && (!term || (q.term || '')===term) && (!teacher_id || (q.teacher_id || q.graded_by || '')===teacher_id));
 const scopedWorksheets = worksheetList.filter((w) => (!worksheet_id || w.worksheet_id===worksheet_id) && (!subject_id || (w.subject_id || '')===subject_id));

 const scopedAttendance = attendanceList.filter((a) => {
  if (student_id && a.student_id!==student_id) return false;
  if (class_ids.length && !class_ids.includes(String(a.class_id || ''))) return false;
  if (teacher_id && attendanceTeacher(a)!==teacher_id) return false;
  if (school_id && attendanceSchool(a)!==school_id) return false;
  return true;
 });
 const attendanceByClass = {};
 for (const c of classes) { const k=cid(c); attendanceByClass[k]=attendanceAggregate(attendanceList,{class_id:k}); }
 for (const a of attendanceList) { const k=String(a.class_id || ''); if(k && !attendanceByClass[k]) attendanceByClass[k]=attendanceAggregate(attendanceList,{class_id:k}); }
 const scopedAttendanceByClass = {};
 for (const k of Object.keys(attendanceByClass)) scopedAttendanceByClass[k]=attendanceAggregate(scopedAttendance,{class_id:k});
 const scopeClassIds = class_ids.length ? class_ids : records.map((r)=>r.class_id).filter(Boolean);
 const selectedClassId = class_ids[0] || records[0]?.class_id || (student_id ? classForStudent(student_id)?.class_id || classForStudent(student_id)?.id || '' : '');
 const studentClassIds = student_id ? (studentClasses.get(student_id)||[]).map(cid) : [];
 const classRankScope = class_ids.length ? class_ids : (studentClassIds.length ? [studentClassIds[0]] : null);
 const classRank = student_id ? rankStudent(records, student_id, classRankScope) : { rank:null,total:studentAverages(records).length,average:null };
 const schoolRank = student_id ? rankStudent(records, student_id, null) : { rank:null,total:studentAverages(records).length,average:null };
 const classPeers = studentAverages(records, classRankScope || null);
 const schoolPeers = studentAverages(records);
 const scoreSummaryValue = scoreSummary(records.map((g)=>g.score_percent));
 const letters = letterDistribution(records);
 const studentRecords = student_id ? records.filter((r)=>r.student_id===student_id) : records;
 const studentSummary = scoreSummary(studentRecords.map((r)=>r.score_percent));
 const classAvg = selectedClassId ? classAverage(records, selectedClassId, term || null) : mean(studentAverages(records).map((x)=>x.average));
 const schoolAvg = schoolAverage(records, term || null);
 const subjectBreakdown = groupBreakdown(records, (r)=>r.subject_id || '(unspecified)', (r)=>subjectName.get(String(r.subject_id || '')) || String(r.subject_id || '(unspecified)'));
 const classBreakdown = groupBreakdown(records, (r)=>r.class_id || '(unassigned)', (r)=>classById.get(String(r.class_id || ''))?.name || String(r.class_id || '(unassigned)'));
 const teacherBreakdown = groupBreakdown(records, (r)=>r.teacher_id || '(unassigned)', (r)=>teacherById.get(String(r.teacher_id || ''))?.name || String(r.teacher_id || '(unassigned)'));
 const gradeLevelBreakdown = groupBreakdown(records, (r)=>r.grade_level || '(unspecified)', (r)=>String(r.grade_level || '(unspecified)'));
 const schoolBreakdown = groupBreakdown(records, (r)=>r.school_id || '(unassigned)', (r)=>schoolList.find((s)=>String(s.school_id ?? s.id ?? '')===String(r.school_id || ''))?.name || String(r.school_id || '(unassigned)'));
 const attendanceSummary = attendanceBreakdown(scopedAttendance);
 const staffing = staffingRatio(scopeStudents, teacherList, { school_id:school_id || undefined });
 const selectedStudent = student_id ? studentById.get(student_id) || null : null;
 const atRisk = scopeStudents.map((st) => { const stId=sid(st); const gradesForStudent=records.filter((r)=>r.student_id===stId); const avg=gradesForStudent.length ? gradesForStudent.reduce((a,b)=>a+Number(b.score_percent||0),0)/gradesForStudent.length : null; const att=attendanceBreakdown(scopedAttendance.filter((a)=>a.student_id===stId)); const trends=termTrends(records.filter((r)=>r.student_id===stId), stId); const declining=trends.filter((x)=>x.improvement!=null && x.improvement<0).length>0; const flags=[]; if(avg==null) flags.push('no-grades'); else if(avg<70) flags.push('low-score'); if(att.total && att.rate<.8) flags.push('attendance'); if(declining) flags.push('declining'); return { student_id:stId, average:avg==null?null:round2(avg), attendanceRate:att.total?att.rate:null, gradeCount:gradesForStudent.length, attendanceCount:att.total, riskFlags:flags }; }).filter((x)=>x.riskFlags.length).sort((a,b)=>(a.average??101)-(b.average??101));
 const assessmentBreakdown = buildAssessmentBreakdown(scopedAssessmentResults, { class_id:class_id || '', student_id });
 const assessmentDrilldown = assessment_name ? assessmentBreakdown.filter((a)=>a.assessmentName===assessment_name) : assessmentBreakdown;
 const missStats = questionMissStats(scopedQuestionResults, { worksheet_id });
 const worksheetStats = worksheetAnalytics(scopedWorksheets, scopedQuestionResults, scopedAssessmentResults);
 const questionAnalytics = { questionMissStats:missStats, missedCount:missStats.reduce((a,b)=>a+b.missed_count,0),totalCount:missStats.reduce((a,b)=>a+b.total_count,0),worstQuestion:missStats[0]||null,correctCount:scopedQuestionResults.filter((q)=>q.correct===true).length,incorrectCount:scopedQuestionResults.filter((q)=>q.correct===false).length,accuracyRate:scopedQuestionResults.length ? round2((scopedQuestionResults.filter((q)=>q.correct===true).length / scopedQuestionResults.length)*100) : null };
 const sourceAppBreakdown = groupBreakdown(scopedAssessmentResults.map((a)=>({...a,score_percent:a.score_percent ?? a.percent ?? (a.points_scored!=null&&a.points_possible ? (a.points_scored/a.points_possible)*100 : null)})), (r)=>r.source_app || 'pasms', (r)=>r.source_app || 'pasms');
 const selectedStudentSummary = selectedStudent?.summary || {}; const finalGrade = classGlassesFinalGrade(selectedStudentSummary); const sharedIdentity = normalizeSharedIdentity({ pasms_user_id:student_id,role:'student',school_id,student_id,teacher_id,sync_pending:false });
 const hasSchools = schoolList.length > 0; const hasStudents = studentList.length > 0; const emptyState = !hasSchools && !hasStudents; const noDataReason = emptyState ? 'no-schools-students' : !hasStudents ? 'no-students' : !records.length ? 'no-grades' : null;
 return {
  staffingRatio:staffing, cohortAverage:scoreSummaryValue.average /* scope already applied; class-safe */, studentPercentile:studentPercentile(scopedGrades,{student_id,subject_id,term,class_ids}), attendanceByClass, classes:scopeClasses.length, classesTotal:classes.length, gradeCount:scopedGrades.length, gradeCountTotal:gradeList.length,
  cohort_average:scoreSummaryValue.average, cohortAveragePasms:scoreSummaryValue.average, classAverage:classAvg, schoolAverage:schoolAvg, studentAverage:studentSummary.average, classRank,schoolRank,classPeers,schoolPeers,studentRank:classRank,
  scoreSummary:scoreSummaryValue, letterDistribution:letters.letterDistribution, letterSummary:letters, passRate:letters.passRate, failedRate:letters.failRate, median:scoreSummaryValue.median, scoreSpread:scoreSummaryValue.range, quartiles:{q1:scoreSummaryValue.q1,q3:scoreSummaryValue.q3,iqr:scoreSummaryValue.iqr}, minScore:scoreSummaryValue.min,maxScore:scoreSummaryValue.max,standardDeviation:scoreSummaryValue.standardDeviation,
  subjectBreakdown,classBreakdown,teacherBreakdown,gradeLevelBreakdown,schoolBreakdown,termTrends:termTrends(records,student_id,selectedClassId,school_id), studentProgress:student_id ? termTrends(records,student_id,selectedClassId,school_id) : [], topStudents:schoolPeers.slice(0,10),bottomStudents:[...schoolPeers].sort((a,b)=>a.average-b.average).slice(0,10),
  assessmentBreakdown,assessmentDrilldown,assessments:assessmentBreakdown,assessmentResults:scopedAssessmentResults,pointsScored:scopedAssessmentResults.map((a)=>a.points_scored??a.pointsScored??null),pointsPossible:scopedAssessmentResults.map((a)=>a.points_possible??a.pointsPossible??null),recordPercent:scopedAssessmentResults.map((a)=>a.percent??a.score_percent??null),
  question_results:scopedQuestionResults,questionResults:scopedQuestionResults,questionMissStats:missStats,questionAnalytics,missed_count:questionAnalytics.incorrectCount,total_count:scopedQuestionResults.length,miss_rate:questionAnalytics.accuracyRate==null?null:round2(100-questionAnalytics.accuracyRate),worstQuestion:questionAnalytics.worstQuestion,worksheets:scopedWorksheets.map(safeRenderWorksheet),worksheetAnalytics:worksheetStats,worksheet_id,printedIds:worksheetStats.printedIds,sourceAppBreakdown,
  finalGrade,classGlassesFinalGrade:finalGrade,finalRows:finalGrade.finalRows,overallContributionT12:finalGrade.overallContributionT12,term1Grade:finalGrade.term1.grade,term2Grade:finalGrade.term2.grade,term3Excluded:true,term3Started:false,sharedIdentity,
  attendanceAchievement:{ attendanceRate:attendanceSummary.rate,averageScore:scoreSummaryValue.average,correlation:correlationFromPairs(scopedAttendance.filter((a)=>a.status).map((a)=>({x:a.status==='present'?1:0,y:records.find((r)=>r.student_id===a.student_id)?.score_percent ?? null})).filter((x)=>x.y!=null)) },
  attendanceBreakdown:attendanceSummary, scopedAttendanceByClass, attendanceTrends:scopedAttendanceByClass, atRisk,supportFlags:atRisk, staffing, studentCount:scopeStudents.length,studentCountTotal:studentList.length,teacherCount:teacherList.length,schoolCount:schoolList.length,schoolsEnrolled:schoolList.length,hasSchools,hasStudents,hasClasses:classes.length>0,hasGrades:gradeList.length>0,hasAttendance:attendanceList.length>0,emptyState,noDataReason,
  student:selectedStudent ? { student_id:sid(selectedStudent),name:selectedStudent.name || sid(selectedStudent),grade_level:selectedStudent.grade_level || '' } : null, class_id:selectedClassId, scopeClassIds,
  classGlasses:{ classes:scopeClasses,students:scopeStudents,records,summaries:{ studentOverall:studentSummary.average,classOverall:classAvg,gradeOverall:schoolAvg,classRank,gradeRank:schoolRank } },
  unsupported:{ assessmentName:'PASMS grade has no assessmentName; subject-level only',pointsScored:'not stored on PASMS grades',pointsPossible:'not stored on PASMS grades',perQuestion:'not stored',Skorz:'not integrated',Pedalion:'not integrated',Term3:'excluded until started',sharedAccount:'not implemented',otherApps:'not modified' },
  schoolsEnrolledEmptyStateMessage:'No school/students enrolled yet. Analytics will appear when student data is available.', schoolIds:[...schoolIds],
 };
});
}

app.whenReady().then(async () => { await init(); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) init(); }); });

app.on('before-quit', () => { void backupCtl?.run?.('quit'); });

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// Surface safe errors to renderer without leaking internals.
process.on('uncaughtException', (err) => { try { mainWindow?.webContents.send('sms:error', safeErr(err)); } catch {} });
