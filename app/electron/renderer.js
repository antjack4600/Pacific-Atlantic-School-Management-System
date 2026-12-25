// Renderer UI for Pacific Atlantic School Management System.
// ECOSYSTEM HIERARCHY: PASMS → Pedalion → Skorz → Class Glasses. PASMS first + focus point + matching + scoring + matching output; Pedalion + Skorz + ClassGlasses standalone + PASMS-linked components.
// Vanilla JS; no framework; escapes all inserted HTML; talks to main ONLY via window.sms (preload); no node access; no secrets.
/* Vanilla, no frameworks. Escape everything inserted. */
'use strict';

/* CHANGE-NOTE 2026-12-26
 * CHANGED: Unified top-right dock with equal uniform color/language tiles and labelled Light/Dark button; added top-right Log out button wired to sms:trustedSignOut with transient status feedback and sign-in state refresh; hover pop + waving-flag animation; dock stays dark; UI prefs also persisted to userData file (local machine).
 * CURRENT-GOAL: Professional, neat, aligned fixed controls + working logout + persistent theme/language in packaged PASMS.
 * OTHER-APPS: Shared pasms-theme/pasms-mode/pasms-lang keys unchanged; PASMS remains system of record; no other app modified.
 * PEDALION-ATTENTION: none
 * VERIFY: node --test tests/*.test.mjs; npm run dist; packaged SMOKE=1 geometry + scroll/overlap + logout check; Desktop launcher.
 */

/* CHANGE-NOTE 2026-12-11
 * CHANGED: renderer supports canonical logo, attendance contrast, shared Language + Color buttons, Settings import-safety move, richer notes convention, Analytics Phase A1 + A2 per-assessment/points/final + A3 Skorz per-question + A4 Pedalion sync + A5 worksheet/source/student/class/teacher/attendance/risk analytics; canonical PASMS-first hierarchy documented; no runtime + scoring change.
 * CURRENT-GOAL: polish PASMS matching + scoring + matching output; PASMS first + Pedalion second + Skorz third + ClassGlasses fourth; Class Glasses-style Analytics + extra PASMS stats; staged Skorz/Pedalion integration.
 * OTHER-APPS: keep window.sms + IPC arg shapes stable; ioDryRun/ioMode read by imports; per-page + migration imports share settings; no other app modified.
 * PEDALION-ATTENTION: Pedalion shared worksheet_id/answer-key/worksheet registry must not replace PASMS gradeFromPercent; Pedalion printed IDs + per-question output must map to PASMS question_results.
 * VERIFY: node --test tests/*.test.mjs; npm run dist; packaged SMOKE=1; color/settings runtime checks.
 */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

// Direct-action Language + Color rows + Light/Dark mode toggle (no popovers; CSP-safe stylesheet swatch colors).
import { LANGS, t, setLang, restoreLang, applyTranslations } from './i18n.mjs';

// PASMS-HANDOFF:
// from_app: Class Glasses
// to_app: PASMS
// status: in-progress
// what: Fixed top-right row of 8 color buttons above row of 9 language buttons (equal horizontal length), Light/Dark mode button to the right; direct buttons, no dropdown menus.
// data_contract: pasms-lang; pasms-theme blue/purple/navy/green/orange/pink/teal/red; pasms-mode light/dark; documentElement.lang/data-theme/data-mode
// notes: Direct click applies theme/language/mode with no reload; user/data content not mistranslated; shared PASMS account/theme preference persistence still future.
// date: 2026-12-25
// author: OpenCode

const THEMES = [
 { id: 'blue', label: 'Blue', color: '#168BE8' },
 { id: 'purple', label: 'Purple', color: '#7025CE' },
 { id: 'navy', label: 'Navy', color: '#101F55' },
 { id: 'green', label: 'Green', color: '#55B65D' },
 { id: 'orange', label: 'Orange', color: '#FF851B' },
 { id: 'pink', label: 'Pink', color: '#E44785' },
 { id: 'teal', label: 'Teal', color: '#0C9A8B' },
 { id: 'red', label: 'Red', color: '#D94A4A' }
];
const THEME_KEY = 'pasms-theme';
const MODE_KEY = 'pasms-mode';
const DEFAULT_THEME = 'blue';
const DEFAULT_MODE = 'light';
const root = document.documentElement;
const colorButtonRow = document.querySelector('#colorButtonRow');
const langList = document.querySelector('#langButtonRow');
const modeToggle = document.querySelector('#modeToggle');
let currentTheme = DEFAULT_THEME;
let currentMode = DEFAULT_MODE;
let currentLang = 'en';

function readPref(key, fallback, allowed = null) {
 try { const value = localStorage.getItem(key); return value && (!allowed || allowed.includes(value)) ? value : fallback; } catch { return fallback; }
}
function writePref(key, value) {
 try { localStorage.setItem(key, value); } catch { /* preference remains in-memory */ }
 try {
  const patch = {};
  if (key === THEME_KEY) patch.theme = value;
  if (key === MODE_KEY) patch.mode = value;
  if (key === 'pasms-lang') patch.lang = value;
  if (Object.keys(patch).length) window.sms?.setUiPrefs?.(patch)?.catch?.(() => {});
 } catch { /* local persistence remains in localStorage */ }
}
async function loadStoredUiPrefs() {
 try {
  const prefs = await window.sms?.getUiPrefs?.();
  if (!prefs || typeof prefs !== 'object') return;
  if (typeof prefs.theme === 'string') { try { localStorage.setItem(THEME_KEY, prefs.theme); } catch {} }
  if (typeof prefs.mode === 'string') { try { localStorage.setItem(MODE_KEY, prefs.mode); } catch {} }
  if (typeof prefs.lang === 'string') { try { localStorage.setItem('pasms-lang', prefs.lang); } catch {} }
 } catch { /* keep localStorage values */ }
}
function langDef(langId = currentLang) { return LANGS.find((l) => l.id === langId) || LANGS[0]; }
function tr(key, fallback = key) { return t(key) || fallback; }

function renderLangList() {
 if (!langList) return;
 clearEl(langList);
 for (const l of LANGS) {
  langList.append(mk('button', { type: 'button', className: `lang-option${l.id === currentLang ? ' active' : ''}`, 'data-lang-set': l.id, lang: l.id, title: l.label, 'aria-label': l.label, 'aria-pressed': String(l.id === currentLang) }, [
   mk('span', { className: 'lang-option-flag', 'aria-hidden': 'true', text: l.flag }),
   mk('span', { className: 'lang-option-label', text: l.short })
  ]));
 }
}
function renderColorRow() {
 if (!colorButtonRow) return;
 clearEl(colorButtonRow);
 for (const th of THEMES) {
  colorButtonRow.append(mk('button', { type: 'button', className: 'swatch', 'data-theme-set': th.id, title: th.label, 'aria-label': `${th.label} theme`, 'aria-pressed': String(th.id === currentTheme) }));
 }
}
function renderLanguageFace() {
 renderLangList();
 applyTranslations();
}
function renderColorFace() {
 const themeButtons = document.querySelectorAll('[data-theme-set]');
 themeButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.themeSet === currentTheme)));
 if (modeToggle) {
  const dark = currentMode === 'dark';
  const icon = modeToggle.querySelector('.mode-icon');
  const label = modeToggle.querySelector('.action-label');
  if (icon) icon.textContent = dark ? '☀' : '☾';
  if (label) label.textContent = dark ? 'Light' : 'Dark';
  modeToggle.title = tr(dark ? 'switchToLightMode' : 'switchToDarkMode', dark ? 'Switch to light mode' : 'Switch to dark mode');
  modeToggle.setAttribute('aria-label', modeToggle.title);
  modeToggle.setAttribute('aria-pressed', String(dark));
 }
 applyTranslations();
}
function applyColorTheme(themeId, mode = currentMode) {
 currentTheme = THEMES.some((th) => th.id === themeId) ? themeId : DEFAULT_THEME;
 currentMode = mode === 'dark' ? 'dark' : 'light';
 root.setAttribute('data-theme', currentTheme); root.setAttribute('data-mode', currentMode);
 writePref(THEME_KEY, currentTheme); writePref(MODE_KEY, currentMode);
 renderColorFace();
 return { theme: currentTheme, mode: currentMode };
}
function applySavedColor() {
 currentTheme = readPref(THEME_KEY, DEFAULT_THEME, THEMES.map((th) => th.id));
 currentMode = readPref(MODE_KEY, DEFAULT_MODE, ['light', 'dark']);
 root.setAttribute('data-theme', currentTheme); root.setAttribute('data-mode', currentMode);
 renderColorFace();
}

if (modeToggle) modeToggle.addEventListener('click', () => applyColorTheme(currentTheme, currentMode === 'dark' ? 'light' : 'dark'));
document.addEventListener('click', (ev) => {
 const target = ev.target;
 if (!target || !target.closest) return;
 const langBtn = target.closest('[data-lang-set]');
 if (langBtn) { currentLang = setLang(langBtn.dataset.langSet); renderLanguageFace(); return; }
 const swatch = target.closest('[data-theme-set].swatch');
 if (swatch) { applyColorTheme(swatch.dataset.themeSet, currentMode); return; }
});
await loadStoredUiPrefs();
applySavedColor(); currentLang = restoreLang(); renderColorRow(); renderLanguageFace(); renderColorFace();

function escapeHtml(v) {
 return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function clearEl(el) { if (el) el.replaceChildren(); }
function txt(v) { return document.createTextNode(String(v == null ? '' : v)); }
function mk(tag, props = {}, children = []) {
 const n = document.createElement(tag);
 for (const [k, val] of Object.entries(props || {})) {
  if (k === 'className') n.className = val;
  else if (k === 'text') n.textContent = val == null ? '' : String(val);
  else if (k === 'dataset') Object.assign(n.dataset, val);
  else if (k.startsWith('on') && typeof val === 'function') n.addEventListener(k.slice(2).toLowerCase(), val);
  else if (val !== false && val != null) n.setAttribute(k, val === true ? '' : String(val));
 }
 for (const c of [].concat(children)) { if (c == null) continue; n.append(c.nodeType ? c : txt(c)); }
 return n;
}

let state = { classes: [], students: [], teachers: [], grades: [], counts: {} };

async function refresh() {
 try {
 state = await window.sms.snapshot();
 renderCounts();
 renderStudents();
 renderClasses();
 renderClassAttendance();
 renderGradebook();
 renderAttendance();
 fillGradeSelects();
 fillAttendanceModeStaff();
 } catch (e) { showError(e); }
}

function showError(e) { console.error('SMS error', e); const r = $('#gradeResult'); if (r) r.textContent = 'Error: ' + (e?.message || e); }

function renderCounts() {
 const c = state.counts || {};
 const items = [['Classes', c.classes], ['Students', c.students], ['Teachers', c.teachers], ['Grades', c.grades]];
 const host = $('#counts');
 clearEl(host);
 for (const [k, v] of items) host.append(mk('div', { className: 'card' }, [mk('div', { className: 'num', text: v ?? 0 }), mk('div', { className: 'lbl', text: k })]));
}

function renderStudents() {
 const body = $('#studentsBody');
 clearEl(body);
 const rows = state.students || [];
 if (!rows.length) { body.append(mk('tr', {}, [mk('td', { colspan: '3', className: 'muted', text: 'No students yet.' })])); return; }
 for (const s of rows) body.append(mk('tr', {}, [mk('td', { text: s.student_id ?? s.id }), mk('td', { text: s.name }), mk('td', { text: s.grade_level ?? '' })]));
}

// Roster search handler — no list appears until the operator searches by ID number or name.
let rosterSearchSeq = 0;
document.getElementById('rosterSearch')?.addEventListener('input', async (e) => {
  const term = e.target.value.trim();
  const seq = ++rosterSearchSeq;
  const body = $('#studentsBody');
  const wrap = $('#studentsTableWrap');
  if (!term) {
   clearEl(body);
   if (wrap) wrap.hidden = true;
   return;
  }
  try {
   const students = await window.sms.getStudents({ query: term });
   if (seq !== rosterSearchSeq) return;
   clearEl(body);
   if (wrap) wrap.hidden = false;
   if (!students || !students.length) {
    body.append(mk('tr', {}, [mk('td', { colspan: '3', className: 'muted', text: 'No matching students, parents or staff found.' })]));
    return;
   }
   for (const s of students) {
    body.append(mk('tr', {}, [mk('td', { text: s.student_id ?? s.id }), mk('td', { text: s.name }), mk('td', { text: s.grade_level ?? '' })]));
   }
  } catch (err) {
   showError(err);
  }
});

function renderClasses() {
 const body = $('#classesBody');
 clearEl(body);
 const rows = state.classes || [];
 if (!rows.length) { body.append(mk('tr', {}, [mk('td', { colspan: '5', className: 'muted', text: 'No classes yet.' })])); return; }
 for (const c of rows) body.append(mk('tr', {}, [mk('td', { text: c.class_id ?? c.id }), mk('td', { text: c.name }), mk('td', { text: c.subject_id ?? '' }), mk('td', { text: c.teacher_id ?? '' }), mk('td', { text: (c.student_ids || []).length })]));
}

function renderGradebook() {
 const body = $('#gradesBody');
 clearEl(body);
 const rows = (state.grades || []).slice().sort((a, b) => String(b.graded_at || '').localeCompare(String(a.graded_at || '')));
 if (!rows.length) { body.append(mk('tr', {}, [mk('td', { colspan: '7', className: 'muted', text: 'No grades yet.' })])); return; }
 for (const g of rows) body.append(mk('tr', {}, [mk('td',{text:g.student_id}), mk('td',{text:g.subject_id ?? ''}), mk('td',{text:g.score_percent}), mk('td',{text:g.letter}), mk('td',{text:g.passed ? 'Pass' : 'Fail'}), mk('td',{text:g.term ?? ''}), mk('td',{text:g.graded_at ?? ''})]));
}

function fillGradeSelects() {
 const classes = state.classes || [];
 const students = state.students || [];
 const fill = (sel, items, getVal, getLabel) => { if (!sel) return; clearEl(sel); for (const it of items) sel.append(mk('option', { value: getVal(it), text: getLabel(it) })); };
 fill($('#gradeClass'), classes, c => c.class_id ?? c.id, c => c.name);
 fill($('#gradeStudent'), students, s => s.student_id ?? s.id, s => s.name);
 fill(document.querySelector('#attClass'), classes, c => c.class_id ?? c.id, c => c.name);
 fill(document.querySelector('#attStudent'), students, s => s.student_id ?? s.id, s => s.name);
}

// Task 8: staff attendance-mode selector (manual toggle target staff member).
function fillAttendanceModeStaff() {
 const sel = document.querySelector('#attModeStaff');
 if (!sel) return;
 clearEl(sel);
 const teachers = state.teachers || [];
 if (!teachers.length) { sel.append(mk('option', { value: '', text: 'Select staff…' })); return; }
 for (const t of teachers) sel.append(mk('option', { value: t.teacher_id ?? t.id ?? '', text: t.name ?? t.teacher_id ?? '' }));
}

// Task 8: per-class attendance take buttons ("Students are present" check-all) rendered from roster.
function renderClassAttendance() {
 const host = document.querySelector('#classAttendance');
 if (!host) return;
 clearEl(host);
 const rows = state.classes || [];
 if (!rows.length) { host.append(mk('p', { className: 'muted', text: 'No classes yet.' })); return; }
 for (const c of rows) {
  const roster = Array.isArray(c.student_ids) ? c.student_ids : [];
  host.append(mk('button', { type: 'button', className: 'take-attendance-btn', 'data-class-id': c.class_id ?? c.id ?? '', text: `Mark all present — ${c.name ?? c.class_id ?? ''} (${roster.length} student${roster.length === 1 ? '' : 's'})` }));
 }
}

function renderAttendance() {
 const body = document.querySelector('#attendanceBody');
 if (!body) return;
 const rows = (state.attendance || []).slice().sort((a, b) => String(b.taken_at || '').localeCompare(String(a.taken_at || '')));
 setSafeHTML(body, rows.map((a) => `<tr><td>${escapeHtml(a.student_id)}</td><td>${escapeHtml(a.class_id)}</td><td>${escapeHtml(a.status)}</td><td>${escapeHtml(a.taken_at ?? '')}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">No attendance yet.</td></tr>`);
}

// Tabs
$$('.tab').forEach((btn) => btn.addEventListener('click', () => {
 const tab = btn.dataset.tab;
 $$('.tab').forEach((b) => b.setAttribute('aria-current', b === btn ? 'page' : 'false'));
 $$('.panel').forEach((p) => { p.hidden = p.id !== tab; });
}));

// Forms
$('#studentForm').addEventListener('submit', async (e) => {
 e.preventDefault();
 const fd = new FormData(e.target);
 await window.sms.createStudent(Object.fromEntries(fd.entries()));
 e.target.reset(); await refresh();
});

$('#classForm').addEventListener('submit', async (e) => {
 e.preventDefault();
 const fd = new FormData(e.target);
 await window.sms.createClass(Object.fromEntries(fd.entries()));
 e.target.reset(); await refresh();
});

$('#gradeForm').addEventListener('submit', async (e) => {
 e.preventDefault();
 const fd = Object.fromEntries(new FormData(e.target).entries());
 try {
 const grade = await window.sms.submitGrade({ ...fd, score_percent: Number(fd.score_percent) });
 $('#gradeResult').textContent = `Saved: ${grade.letter} — ${grade.passed ? 'Pass' : 'Fail'} (${grade.score_percent}%, ${grade.letter}=${grade.level})`;
 await refresh();
 } catch (err) { $('#gradeResult').textContent = 'Error: ' + (err?.message || err); }
});

const parentForm = document.querySelector('#parentForm');
if (parentForm) parentForm.addEventListener('submit', async (e) => { e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries()); try { await window.sms.createParent(fd); e.target.reset(); await refresh(); } catch (err) { showError(err); } });

const portalForm = document.querySelector('#portalForm');
if (portalForm) portalForm.addEventListener('submit', async (e) => {
 e.preventDefault();
 const fd = Object.fromEntries(new FormData(e.target).entries());
 try { const p = await window.sms.getPortal(fd); renderPortal(p); } catch (err) { setSafeHTML(document.querySelector('#portalView'), `<p class="muted">Error: ${escapeHtml(err?.message||err)}</p>`); }
});

function renderPortal(p) {
 const host = document.querySelector('#portalView');
 if (!host) return;
 const ro = p.readOnly ? 'read-only' : 'can edit/grade';
 const people = (p.students || (p.student ? [p.student] : []));
 setSafeHTML(host, `
 <p class="muted">Role <strong>${escapeHtml(p.role)}</strong> · ${escapeHtml(ro)} · ${p.classes.length} class(es) · ${people.length} student(s) · ${p.grades.length} grade(s) · ${p.attendance.length} attendance</p>
 <h3>Classes</h3><ul>${p.classes.map((c)=>`<li>${escapeHtml(c.name)} (${escapeHtml(c.class_id ?? c.id)})</li>`).join('')||'<li class="muted">none</li>'}</ul>
 <h3>Student(s)</h3><ul>${people.map((s)=>`<li>${escapeHtml(s.name)} (${escapeHtml(s.student_id ?? s.id)})</li>`).join('')||'<li class="muted">none</li>'}</ul>
 <h3>Grades</h3><ul>${p.grades.map((g)=>`<li>${escapeHtml(g.student_id)} · ${escapeHtml(g.subject_id ?? '')} · ${escapeHtml(g.score_percent)}% · <strong>${escapeHtml(g.letter)}</strong> · ${g.passed?'Pass':'Fail'}</li>`).join('')||'<li class="muted">none</li>'}</ul>
 <h3>Attendance</h3><ul>${p.attendance.map((a)=>`<li>${escapeHtml(a.student_id)} · ${escapeHtml(a.status)} · ${escapeHtml(a.taken_at ?? '')}</li>`).join('')||'<li class="muted">none</li>'}</ul>`);
}

// messages + finance
const messageForm = document.querySelector('#messageForm');
if (messageForm) messageForm.addEventListener('submit', async (e) => { e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries()); try { await window.sms.sendMessage(fd); e.target.reset(); await refreshMessages(); } catch (err) { showError(err); } });
const financeForm = document.querySelector('#financeForm');
if (financeForm) financeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target).entries());
  // flat scalar; amount finite; round money 2 (server round2); no negative except credit/refund; NO payment processing; NO tax; no client role; no secrets
  fd.amount = round2(Number(fd.amount));
  if (!Number.isFinite(fd.amount)) { showError(new Error('invalid-argument: amount must be a finite number')); return; }
  try { await window.sms.createFinance(fd); e.target.reset(); await refreshFinance(); } catch (err) { showError(err); }
});

async function refreshMessages() { try { const { messages } = await window.sms.getMessages({}); const ul=document.querySelector('#messagesBody'); if(ul) setSafeHTML(ul, messages.map((m)=>`<li><strong>${escapeHtml(m.from)}→${escapeHtml(m.to)}</strong> ${escapeHtml(m.subject||'')}: ${escapeHtml(m.body)}</li>`).join('')||'<li class="muted">No messages.</li>'); } catch {} }

// ---- Task 6 Finance tab: totals / balance / aging / period / audit / reconciliation / CSV / XLSX / payroll / expense / vendor / no-payment ----
// Role checked SERVER-SIDE (app/roles.mjs can; ACTOR server-built; NO client role). NO payment processing; NO disbursement; NO tax;
// disbursement=not_processed; tax_withholding=not_calculated; round money 2; no negative except credit/refund; flat scalar; no secrets; escapes all.
function round2(n) { const x = Number(n); if (!Number.isFinite(x)) return 0; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; }
function money(n) { return round2(n); }
const AGING_BUCKETS = ['current', '1-30', '31-60', '61-90', '90+'];
const setText = (sel, t) => { const el = document.querySelector(sel); if (el) el.textContent = t; };
function setSafeHTML(el, html) {
  if (!el) return;
  const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,meta,base').forEach(n => n.remove());
  doc.querySelectorAll('*').forEach(n => {
    for (const a of [...n.attributes]) {
      const name = a.name.toLowerCase();
      const val = String(a.value || '').trim().toLowerCase();
      if (name.startsWith('on') || val.startsWith('javascript:') || name === 'srcdoc') n.removeAttribute(a.name);
    }
  });
  el.replaceChildren(...doc.body.childNodes);
}
const setHtml = (sel, h) => { const el = document.querySelector(sel); if (el) setSafeHTML(el, h); };

async function refreshFinance(filterStudent) {
  try {
    const sid = typeof filterStudent === 'string' ? filterStudent.trim() : (document.querySelector('#finStudentFilter')?.value || '').trim();
    const args = sid ? { student_id: sid } : {};
    const { records, totals, studentBalance, aging, byPeriod, byAccountTag, disbursement, tax_withholding, no_payment, source } =
      await window.sms.getFinance(args);
    setText('#financeSource', source === 'trusted' ? 'Data source: trusted backend (online).' : 'Data source: local.');
    renderFinanceTotals(totals || {});
    renderFinanceBalance(sid, studentBalance, totals || {});
    renderFinanceRecords(records || []);
    renderAging(aging || {});
    renderPeriod(byPeriod || {});
    renderAudit(records || []);
    void byAccountTag; void disbursement; void tax_withholding; void no_payment;
  } catch (e) { showError(e); }
  await refreshExpenses();
  await refreshVendors();
}

function renderFinanceTotals(t) {
  // totals: charged/paid/credited/refunded/balance; round money 2; honest no-payment/no-tax
  setText('#financeTotals',
    `Totals · charged ${money(t.charged)} · paid ${money(t.paid)} · credited ${money(t.credited)} · refunded ${money(t.refunded)} · ` +
    `balance ${money(t.balance)} · round money 2 · no payment processing · no disbursement · no tax · disbursement=not_processed · tax_withholding=not_calculated`);
}

function renderFinanceBalance(sid, studentBalance, totals) {
  // balance: overall + per-student; charge +, payment -, credit -, refund +; round money 2
  const overall = money(totals.balance);
  const perStudent = (sid && studentBalance != null) ? `Student balance (${sid}): ${money(studentBalance)} · ` : 'Student balance: (filter by student id) · ';
  const el = document.querySelector('#financeBalance');
  if (el) el.textContent = `${perStudent}Overall balance: ${overall} · studentBalance · round money 2 · no payment`;
}

function renderFinanceRecords(records) {
  // flat scalar; escaped; period + audit columns; no secrets
  const body = document.querySelector('#financeBody');
  if (!body) return;
  setSafeHTML(body, records.map((r) => `<tr>
    <td>${escapeHtml(r.student_id)}</td><td>${escapeHtml(r.type)}</td><td>${money(r.amount)}</td>
    <td>${escapeHtml(r.category ?? '')}</td><td>${escapeHtml(r.term ?? '')}</td><td>${escapeHtml(r.period ?? '')}</td>
    <td>${escapeHtml(r.account_tag ?? '')}</td><td>${escapeHtml(r.audit_id ?? '')}</td></tr>`).join('')
    || `<tr><td colspan="8" class="muted">No records.</td></tr>`);
}

function renderAging(aging) {
  const buckets = (aging && aging.buckets) ? aging.buckets : aging;
  const rows = AGING_BUCKETS.map((b) => `<tr><th scope="row">${escapeHtml(b)}</th><td>${money(buckets?.[b] ?? 0)}</td></tr>`).join('');
  setHtml('#agingBody', rows);
  const total = aging && aging.total != null ? aging.total : AGING_BUCKETS.reduce((s, b) => s + (Number(buckets?.[b]) || 0), 0);
  setText('#agingTotal', `Aging total ${money(total)} · as_of ${aging?.as_of ?? ''} · round money 2 · no double count · not due-date aging · not GAAP`);
}

function renderPeriod(byPeriod) {
  const entries = Object.entries(byPeriod || {});
  const rows = entries.map(([period, t]) => `<tr>
    <td>${escapeHtml(period === '' ? "''" : period)}</td>
    <td>${money(t.charged)}</td><td>${money(t.paid)}</td><td>${money(t.credited)}</td><td>${money(t.refunded)}</td>
    <td>${money(t.balance)}</td><td>${escapeHtml(t.count ?? 0)}</td></tr>`).join('');
  setHtml('#periodBody', rows || `<tr><td colspan="7" class="muted">No periods yet.</td></tr>`);
}

function renderAudit(records) {
  // audit: audit_id, entity, action, actor/created_by (server-side local-admin; no client role; no real-auth), at/recorded_at; no secrets
  const rows = records.map((r) => `<tr>
    <td>${escapeHtml(r.audit_id ?? '')}</td>
    <td>${escapeHtml(r.entity ?? r.type ?? 'finance')}</td>
    <td>${escapeHtml(r.action ?? 'create')}</td>
    <td>${escapeHtml(r.actor ?? r.created_by ?? 'local-admin')}</td>
    <td>${escapeHtml(r.at ?? r.recorded_at ?? '')}</td></tr>`).join('');
  setHtml('#auditBody', rows || `<tr><td colspan="5" class="muted">No audit records yet. audit_id generated; created_by server-side local-admin.</td></tr>`);
}

async function refreshExpenses() {
  try {
    const { expenses } = await window.sms.getExpenses({});
    const list = (expenses || []);
    const body = document.querySelector('#expenseBody');
    if (body) setSafeHTML(body, list.map((e) => `<tr>
      <td>${money(e.amount)}</td><td>${escapeHtml(e.category ?? '')}</td><td>${escapeHtml(e.vendor_id ?? '')}</td>
      <td>${escapeHtml(e.account_tag ?? '')}</td><td>${escapeHtml(e.period ?? '')}</td><td>${escapeHtml(e.approval_status ?? '')}</td></tr>`).join('')
      || '<tr><td colspan="6" class="muted">No expenses. no payment; disbursement=not_processed; tax_withholding=not_calculated.</td></tr>');
  } catch { /* optional channel */ }
}

async function refreshVendors() {
  try {
    const { vendors } = await window.sms.getVendors({});
    const list = (vendors || []);
    const body = document.querySelector('#vendorBody');
    if (body) setSafeHTML(body, list.map((v) => `<tr>
      <td>${escapeHtml(v.name ?? '')}</td><td>${escapeHtml(v.vendor_id ?? '')}</td>
      <td>${escapeHtml(v.contact ?? v.email ?? '')}</td><td>${escapeHtml(v.category ?? '')}</td></tr>`).join('')
      || '<tr><td colspan="4" class="muted">No vendors. no payment; no bank details; no secrets.</td></tr>');
  } catch { /* optional channel */ }
}

// ---- Task 7: Analytics tab: cohort averages, ranks, attendance, staffing (server-side via sms:getAnalytics; role-scoped; no names in rank views) ----
/* Analytics Phase A1 renderer: Class Glasses layout + PASMS stats; escaped output; no invented data. */
function analyticsPct(v) { return v === null || v === undefined ? 'No data' : `${Number(v).toFixed(1)}%`; }
function analyticsNum(v, digits = 1) { return v === null || v === undefined || !Number.isFinite(Number(v)) ? 'No data' : Number(v).toFixed(digits); }
function renderRankGrid(title, subtitle, peers, selectedStudent, rank, total, tone='brand') {
 const list=Array.isArray(peers)?peers:[]; const totalPeers=list.length; const name=selectedStudent?.name || selectedStudent?.student_id || 'Student';
 return `
 <div class="side-rank-card">
  <div class="side-rank-head"><div><h3>${escapeHtml(title)}</h3><p class="muted small">${escapeHtml(subtitle)}</p></div><div class="rank-badge ${tone==='orange'?'alt':''}"><span class="rank-badge-label">Rank</span><span class="rank-badge-value">${rank ? `${rank}/${total}` : '—'}</span></div></div>
  <div class="rank-grid vertical">
   ${list.map((p,i)=> { const r=i+1; const id=p.studentId ?? p.student_id ?? ''; const isSel=id===selectedStudent?.id || id===selectedStudent?.student_id; return `<div class="rank-box${isSel?' selected':''}" title="${escapeHtml((isSel ? name : `Student ${r}`) + ` — Rank ${r} / ${list.length} — ${analyticsPct(p.average)}`)}"><div class="rank-box-pos">#${r}</div><div class="rank-box-star">${isSel?'★':(r<=3?(r===1?'🥇':r===2?'🥈':'🥉'):'')}</div><div class="rank-box-pct">${p.average==null?'—':Number(p.average).toFixed(0)}%</div>${isSel?`<div class="rank-box-name">${escapeHtml(String(name).split(' ')[0])}</div>`:''}</div>`; }).join('') || '<p class="muted">No rank data.</p>'}
  </div>
  <div class="rank-legend"><span>🏆 1st</span><span class="rank-legend-center"><strong>${rank ? `${rank}/${total}` : '—'}</strong></span><span>Last place</span></div>
 </div>`;
}
function renderTermTable(rows) {
 return `<table class="table"><caption>Overall performance by term; student vs class vs school averages; higher is better.</caption><thead><tr><th>Term</th><th>Student</th><th>Class average</th><th>School average</th><th>Improvement</th><th>Grades</th></tr></thead><tbody>${(rows||[]).map((r)=>`<tr><td>${escapeHtml(r.term)}</td><td>${analyticsPct(r.student)}</td><td>${analyticsPct(r.classAverage)}</td><td>${analyticsPct(r.schoolAverage)}</td><td>${r.improvement==null?'No data':(r.improvement>=0?'▲ +':'▼ ')+analyticsNum(Math.abs(r.improvement))}</td><td>${escapeHtml(r.gradeCount??0)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No term data.</td></tr>'}</tbody></table>`;
}
function renderBreakdown(title, rows, caption, extraClass = '') {
 return `<div class="chart-card${extraClass ? ` ${extraClass}` : ''}"><h3>${escapeHtml(title)}</h3><div class="table-wrap"><table class="table"><caption>${escapeHtml(caption)}</caption><thead><tr><th>Name</th><th>Grades</th><th>Students</th><th>Average</th><th>Median</th><th>Pass rate</th><th>Range</th></tr></thead><tbody>${(rows||[]).map((r)=>`<tr><td>${escapeHtml(r.name || r.id)}</td><td>${escapeHtml(r.gradeCount??0)}</td><td>${escapeHtml(r.studentCount??0)}</td><td>${analyticsPct(r.average)}</td><td>${analyticsPct(r.median)}</td><td>${analyticsPct(r.passRate)}</td><td>${r.scoreSummary?.min==null?'No data':`${analyticsNum(r.scoreSummary.min)}–${analyticsNum(r.scoreSummary.max)}`}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No data.</td></tr>'}</tbody></table></div></div>`;
}
function renderAssessmentBreakdown(rows, selectedName='') {
 const list=Array.isArray(rows)?rows:[]; return `<div class="chart-card assessment-drilldown"><h3>Assessments, benchmarks &amp; exams</h3><p class="muted small">Real <code>assessmentName</code>; per-term; per-classmate; class average; rank; distribution; no invented points.</p><div class="assessment-list">${list.map((a)=> { const name=a.assessmentName || a.assessment_name || ''; const distribution=a.classDistribution || []; const rank=distribution.findIndex((x)=>x.studentId===a.selectedStudent); const student=a.studentScore; return `<details class="assessment-detail${name===selectedName?' selected':''}"><summary><span class="assessment-name">${escapeHtml(name)} <span class="muted small">(${escapeHtml(a.term||'')})</span></span><span class="assessment-score ${a.classAverage==null?'':(a.classAverage>=70?'good':'bad')}">Class ${analyticsPct(a.classAverage)}</span><span class="muted small">${escapeHtml(a.total_count??a.studentCount??0)} student(s) · ${escapeHtml(a.gradeCount??0)} grade(s)</span></summary><div class="cards assessment-cards"><div class="card"><div class="card-label">Class average</div><div class="card-value">${analyticsPct(a.classAverage)}</div></div><div class="card"><div class="card-label">Student score</div><div class="card-value">${analyticsPct(student ?? a.studentAverage ?? null)}</div></div><div class="card"><div class="card-label">Rank</div><div class="card-value">${rank>=0 ? `${rank+1}/${distribution.length}` : (a.rank || 'No data')}</div></div><div class="card"><div class="card-label">Difference</div><div class="card-value">${a.difference==null ? 'No data' : `${a.difference>=0?'▲ +':'▼ '}${analyticsNum(Math.abs(a.difference))}`}</div></div></div><div class="rank-grid">${distribution.map((x,i)=>`<div class="rank-box${x.isSelected?' selected':''}"><div class="rank-box-pos">#${i+1}</div><div class="rank-box-star">${i<3?(i===0?'🥇':i===1?'🥈':'🥉'):''}</div><div class="rank-box-pct">${analyticsNum(x.average,0)}%</div></div>`).join('') || '<p class="muted">No classmates.</p>'}</div></details>`; }).join('') || '<p class="muted">No per-assessment data. PASMS grades alone cannot invent assessmentName + per-classmate points.</p>'}</div></div>`; }
function renderFinalGrade(finalGrade) {
 const f=finalGrade||{}; const rows=Array.isArray(f.finalRows)?f.finalRows:[]; const hasData=rows.some((r)=>r.contribution!=null || r.grade); return `<div class="panel wide"><h3>Final grade</h3><p class="muted small">Class Glasses Final Grade + contribution from real summary. Final grade + contribution values are not invented. Term 1 + Term 2; <strong>Term 3 excluded until started</strong>. PASMS accumulative report cards remain separate.</p>${hasData ? `<div class="cards"><div class="card"><div class="card-label">Term 1 grade</div><div class="card-value">${escapeHtml(f.term1?.grade || 'No data')}</div></div><div class="card"><div class="card-label">Term 2 grade</div><div class="card-value">${escapeHtml(f.term2?.grade || 'No data')}</div></div><div class="card"><div class="card-label">Overall contribution (Terms 1–2)</div><div class="card-value">${f.overallContributionT12==null?'No data':`${analyticsNum(Number(f.overallContributionT12)*100,2)}%`}</div><div class="muted small">Term 3 not started — excluded.</div></div></div><div class="chart-card"><h4>How final grades are calculated</h4><table class="table"><thead><tr><th>Term</th><th>Contribution to final grade</th><th>Student grade</th></tr></thead><tbody>${rows.map((r)=>`<tr><td><strong>${escapeHtml(r.label)}</strong></td><td>${r.contribution==null?'No data':`${analyticsNum(Number(r.contribution)*100,2)}%`}</td><td>${escapeHtml(r.grade || (r.note ? '—' : 'No data'))}</td></tr>`).join('')}</tbody></table><p class="muted small">Contribution = weighted portion that term adds to final result. Source values are read, not inferred.</p></div>` : '<p class="muted">No final grade data. Add verified Term 1 / Term 2 contribution + grade summaries; no fabricated values.</p>'}</div>`; }
function renderQuestionAnalytics(p) {
 const q=p.questionAnalytics||{}; const misses=Array.isArray(p.questionMissStats)?p.questionMissStats:(q.questionMissStats||[]); const worksheets=p.worksheetAnalytics||{}; return `<div class="chart-card"><h3>Per-question miss stats + worksheet analytics</h3><p class="muted small">Which question students missed; missed_count; total_count; miss_rate; per-worksheet; per-student; per-class; per-subject; per-teacher; per-term; accuracy; completion; trends; printed IDs; source app.</p><div class="cards"><div class="card"><div class="card-label">Accuracy</div><div class="card-value">${analyticsPct(q.accuracyRate)}</div></div><div class="card"><div class="card-label">Incorrect</div><div class="card-value">${escapeHtml(q.incorrectCount??0)}</div></div><div class="card"><div class="card-label">Worst question</div><div class="card-value smalltext">${escapeHtml(q.worstQuestion?.question_id || 'No data')}</div></div><div class="card"><div class="card-label">Worksheets</div><div class="card-value">${escapeHtml(worksheets.worksheetCount??0)}</div></div></div><div class="table-wrap"><table class="table"><caption>N students missed question X</caption><thead><tr><th>Question</th><th>Missed</th><th>Total</th><th>Miss rate</th></tr></thead><tbody>${misses.map((m)=>`<tr><td>${escapeHtml(m.question_id)}</td><td>${escapeHtml(m.missed_count)}</td><td>${escapeHtml(m.total_count)}</td><td>${analyticsPct(m.miss_rate)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No per-question rows.</td></tr>'}</tbody></table></div><p class="muted small">Skorz / Pedalion / printed worksheets require real <code>question_results</code> + <code>worksheets</code> + shared <code>worksheet_id</code>; no invented answer keys.</p></div>`; }
function renderAnalytics(p) {
 const host=document.querySelector('#analyticsBody'); if(!host) return; const msg=document.querySelector('#analyticsMsg'); const es='No school/students enrolled yet. Analytics will appear when student data is available.';
 if (p?.emptyState || (!p?.hasSchools && !p?.hasStudents)) { setSafeHTML(host, `<div class="analytics-empty" role="status"><h3>No analytics yet</h3><p>${es}</p></div>`); if(msg) msg.textContent=''; return; }
 const records=p.classGlasses?.records || []; const score=p.scoreSummary || {}; const letters=p.letterSummary || {}; const attendance=p.attendanceBreakdown || {};
 const selected=p.student || {student_id:'',name:'Student'}; const classRank=p.classRank || {}; const schoolRank=p.schoolRank || {}; const classAvg=p.classAverage; const schoolAvg=p.schoolAverage; const studentAvg=p.studentAverage; const perf=studentAvg==null||classAvg==null ? 'Not enough data yet to compare with class average.' : Math.abs(studentAvg-classAvg)<0.5 ? `Right around the class average (${analyticsPct(classAvg)}).` : studentAvg>classAvg ? `Above class average by ${analyticsNum(studentAvg-classAvg)} points. Good work.` : `Below class average by ${analyticsNum(classAvg-studentAvg)} points. Needs support.`;
 const gradePerf=studentAvg==null||schoolAvg==null ? 'Not enough data yet to compare with school average.' : studentAvg>=schoolAvg ? 'Above school average.' : 'Below school average.';
 const noData=!records.length; const scopeName=p.classGlasses?.classes?.[0]?.name || 'Class';
 if (noData) { setSafeHTML(host, `<div class="analytics-empty" role="status"><h3>No analytics data in this view</h3><p>No matching grades, attendance, classes, or scoped records. No fake/sample data.</p></div>`); if(msg) msg.textContent=''; return; }
 setSafeHTML(host, `
  <section class="student-hero analytics-hero"><div><p class="eyebrow">${escapeHtml(scopeName)} · ${escapeHtml(selected.grade_level || 'PASMS')}</p><h3 class="student-title">${escapeHtml(selected.name || 'School-wide analytics')}</h3><p class="muted">General performance overview (available terms). No other names in rank views.</p></div><div class="hero-pills"><span class="pill ${studentAvg!=null&&classAvg!=null?(studentAvg>=classAvg?'good':'bad'):''}">${studentAvg!=null&&classAvg!=null?(studentAvg>=classAvg?'▲ Above class average':'▼ Below class average'):'● Near class average'}</span>${classRank.rank===1?'<span class="pill celebrate">🏆 Top 1 in class</span>':''}${schoolRank.rank===1?'<span class="pill celebrate">🏆 Top 1 in school</span>':''}</div></section>
  <div class="dashboard-layout analytics-layout">
   <aside class="side-rail">${renderRankGrid('Class rank','All class students; per-student average; no names except selected.',p.classPeers,selected,classRank.rank,classRank.total)}</aside>
   <main class="main-col">
    <div class="cards">
     <div class="card"><div class="card-label">Overall average</div><div class="card-value">${analyticsPct(studentAvg ?? score.average)}</div><div class="muted small">${escapeHtml(perf)}</div></div>
     <div class="card"><div class="card-label">Class average</div><div class="card-value">${analyticsPct(classAvg)}</div><div class="muted small">${escapeHtml(scopeName)}</div></div>
     <div class="card"><div class="card-label">School average</div><div class="card-value">${analyticsPct(schoolAvg)}</div><div class="muted small">${escapeHtml(gradePerf)}</div></div>
     <div class="card"><div class="card-label">Class rank</div><div class="card-value">${classRank.rank ? `${classRank.rank}/${classRank.total}` : '—'}</div></div>
     <div class="card"><div class="card-label">School rank</div><div class="card-value">${schoolRank.rank ? `${schoolRank.rank}/${schoolRank.total}` : '—'}</div></div>
     <div class="card"><div class="card-label">Pass rate</div><div class="card-value">${analyticsPct(p.passRate ?? letters.passRate)}</div><div class="muted small">Fail &lt;70; C 70–79; B 80–89; A 90–100</div></div>
     <div class="card"><div class="card-label">Median</div><div class="card-value">${analyticsPct(p.median ?? score.median)}</div></div>
     <div class="card"><div class="card-label">Score spread</div><div class="card-value">${p.scoreSpread==null?'No data':analyticsNum(p.scoreSpread)}</div><div class="muted small">Min ${analyticsNum(score.min)} · Max ${analyticsNum(score.max)} · SD ${analyticsNum(score.standardDeviation)}</div></div>
     <div class="card"><div class="card-label">Attendance</div><div class="card-value">${analyticsPct((attendance.rate??0)*100)}</div><div class="muted small">${escapeHtml(attendance.present??0)} present · ${escapeHtml(attendance.absent??0)} absent · ${escapeHtml(attendance.tardy??0)} tardy · ${escapeHtml(attendance.leave??0)} leave</div></div>
     <div class="card"><div class="card-label">Staffing ratio</div><div class="card-value">${p.staffingRatio==null?'No data':analyticsNum(p.staffingRatio)}</div></div>
     <div class="card"><div class="card-label">Scoped grades</div><div class="card-value">${escapeHtml(p.gradeCount??0)}</div><div class="muted small">${escapeHtml(p.classes??0)} class(es) · ${escapeHtml(p.studentCount??0)} student(s)</div></div>
     <div class="card"><div class="card-label">Letter distribution</div><div class="card-value smalltext">A ${escapeHtml(p.letterDistribution?.A??0)} · B ${escapeHtml(p.letterDistribution?.B??0)} · C ${escapeHtml(p.letterDistribution?.C??0)} · F ${escapeHtml(p.letterDistribution?.F??0)}</div></div>
    </div>
    <div class="chart-card"><h3>Overall performance by term</h3><p class="muted small">Real PASMS grades; no invented pointsScored/pointsPossible; Term 3 excluded from Class Glasses Final Grade until started.</p>${renderTermTable(p.termTrends)}</div>
    <div class="chart-card"><h3>Assessments, benchmarks &amp; exams</h3><p class="muted small">PASMS per-subject + per-class breakdown; per-assessment drilldown requires real <code>assessment_name</code> + per-classmate scores.</p><div class="assessment-list">${(p.subjectBreakdown||[]).map((r)=>`<div class="assessment-row"><span class="assessment-name">${escapeHtml(r.name)}</span><span class="assessment-score ${r.average==null?'':(r.average>=70?'good':'bad')}">${analyticsPct(r.average)}</span><span class="muted small">${analyticsPct(r.passRate)} pass · ${escapeHtml(r.gradeCount)} grades</span></div>`).join('') || '<p class="muted">No scoped subjects.</p>'}</div></div>
   </main>
   <aside class="side-rail">${renderRankGrid('School rank','All school students (available terms); per-student average; no names.',p.schoolPeers,selected,schoolRank.rank,schoolRank.total,'orange')}</aside>
  </div>`); // Append detailed tables + final grade honesty + risk. Keep renderer simple; all values escaped.
 host.insertAdjacentHTML('beforeend', `
  ${renderBreakdown('Per-class breakdown',p.classBreakdown,'Class rank/performance; PASMS grades reconstruct class from classes.student_ids.','class-breakdown')}
  ${renderBreakdown('Per-subject breakdown',p.subjectBreakdown,'Subject average, spread, pass rate.','subject-breakdown')}
  ${renderAssessmentBreakdown(p.assessmentBreakdown,p.assessment_name || '')}
  ${renderQuestionAnalytics(p)}
  ${renderBreakdown('Per-teacher breakdown',p.teacherBreakdown,'Teacher-scoped performance.','teacher-breakdown')}
  ${renderBreakdown('Per-grade-level breakdown',p.gradeLevelBreakdown,'Grade-level performance.','grade-level-breakdown')}
${renderFinalGrade(p.finalGrade)}
  <div class="chart-card"><h3>Attendance breakdown + support</h3><p class="muted small">Observed attendance; no invented absence. Non-present ${escapeHtml(attendance.nonPresent??0)} · non-present rate ${analyticsPct(attendance.nonPresentRate)} · absent rate ${analyticsPct(attendance.absentRate)} · tardy rate ${analyticsPct(attendance.tardyRate)} · leave rate ${analyticsPct(attendance.leaveRate)}</p><div class="assessment-list">${(p.atRisk||[]).map((r)=>`<div class="assessment-row"><span class="assessment-name">Student ${escapeHtml(r.student_id)}</span><span class="assessment-score bad">${analyticsPct(r.average)}</span><span class="muted small">${escapeHtml((r.riskFlags||[]).join(' · '))}</span></div>`).join('') || '<p class="muted">No observed risk flags.</p>'}</div></div>
  <details class="chart-card"><summary>Per-class attendance</summary><div class="table-wrap"><table class="table"><thead><tr><th>Class</th><th>Present</th><th>Absent</th><th>Tardy</th><th>Leave</th><th>Rate</th></tr></thead><tbody>${Object.entries(p.attendanceByClass||{}).map(([id,a])=>`<tr><td>${escapeHtml(id)}</td><td>${escapeHtml(a.present??0)}</td><td>${escapeHtml(a.absent??0)}</td><td>${escapeHtml(a.tardy??0)}</td><td>${escapeHtml(a.leave??0)}</td><td>${analyticsPct((a.rate??0)*100)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No attendance.</td></tr>'}</tbody></table></div></details>`); // removed placeholder output replaced? see cleanup
 // Detailed breakdowns are appended separately; no placeholder output.
}
document.querySelector('#analyticsFilters')?.addEventListener('submit', (e) => { e.preventDefault(); refreshAnalytics(); });
document.querySelector('#analyticsReset')?.addEventListener('click', () => { setTimeout(() => refreshAnalytics(), 0); });

async function refreshAnalytics() {
 const msg=document.querySelector('#analyticsMsg');
 try {
  const class_id=(document.querySelector('#analyticsClass')?.value || '').trim() || undefined;
  const r=await window.sms.getAnalytics({
   teacher_id:(document.querySelector('#analyticsTeacher')?.value || '').trim() || undefined,
   student_id:(document.querySelector('#analyticsStudent')?.value || '').trim() || undefined,
   subject_id:(document.querySelector('#analyticsSubject')?.value || '').trim() || undefined,
   term:(document.querySelector('#analyticsTerm')?.value || '').trim() || undefined,
   school_id:(document.querySelector('#analyticsSchool')?.value || '').trim() || undefined,
   class_id, class_ids:class_id ? [class_id] : undefined,
   assessment_name:(document.querySelector('#analyticsAssessment')?.value || '').trim() || undefined,
   worksheet_id:(document.querySelector('#analyticsWorksheet')?.value || '').trim() || undefined,
  });
  renderAnalytics(r); const emptyState=r?.emptyState || (!r?.hasSchools && !r?.hasStudents); if(msg) msg.textContent=emptyState ? 'No school/students enrolled yet. Analytics will appear when student data is available.' : 'Analytics loaded; computed from verified PASMS data; no names in rank views; no invented data.';
 } catch(e){ if(msg) msg.textContent='Error: ' + (e?.message || e); }
}

// ---- Task 8: Attendance manual toggle / class attendance / QR scan / self mark ----
const attModeToggle = document.querySelector('#attendanceModeToggle');
const attModeState = document.querySelector('#attendanceModeState');
const attMsgEl = () => document.querySelector('#attMsg');
let attModeOn = false;
async function setAttendanceMode(on) {
 const staff_id = (document.querySelector('#attModeStaff')?.value || '').trim();
 const teacher = (state.teachers || []).find((t) => String(t.teacher_id ?? t.id ?? '') === staff_id) || (state.teachers || [])[0];
 const sid = staff_id || String((teacher && (teacher.teacher_id ?? teacher.id)) || '');
 const res = await window.sms.setAttendanceMode({ staff_id: sid, on });
 attModeOn = res && res.mode ? String(res.mode) === 'present' : !!on;
 if (attModeState) attModeState.textContent = attModeOn ? 'Present' : 'Not present';
 if (attModeToggle) attModeToggle.classList.toggle('on', attModeOn);
 if (attModeToggle) attModeToggle.setAttribute('aria-pressed', String(attModeOn));
 return res;
}
if (attModeToggle) attModeToggle.addEventListener('click', async () => { await setAttendanceMode(!attModeOn); });
document.querySelector('#attScanRun')?.addEventListener('click', async () => {
 const msg = attMsgEl();
 const student_id = (document.querySelector('#attScanStudent')?.value || '').trim();
 const class_id = (document.querySelector('#attScanClass')?.value || '').trim();
 const status = (document.querySelector('#attScanStatus')?.value || 'present');
 if (!student_id || !class_id) { if (msg) msg.textContent = 'Enter student ID + class ID.'; return; }
 try { const r = await window.sms.attendanceScan({ student_id, class_id, status }); if (msg) msg.textContent = `Attendance marked: ${r?.status ?? status} (scan).`; await refresh(); } catch (e) { if (msg) msg.textContent = 'Error: ' + (e?.message || e); }
});
document.querySelector('#attSelfMark')?.addEventListener('click', async () => {
 const msg = attMsgEl();
 const student_id = (document.querySelector('#attSelfStudent')?.value || '').trim();
 const class_id = (document.querySelector('#attScanClass')?.value || '').trim();
 if (!student_id || !class_id) { if (msg) msg.textContent = 'Enter student ID + class ID.'; return; }
 try { const r = await window.sms.attendanceScan({ student_id, class_id, status: 'present' }); if (msg) msg.textContent = `Self attendance marked: ${r?.status ?? 'present'}.`; await refresh(); } catch (e) { if (msg) msg.textContent = 'Error: ' + (e?.message || e); }
});
document.addEventListener('click', async (ev) => {
 const btn = ev.target && ev.target.closest ? ev.target.closest('.take-attendance-btn') : null;
 if (!btn) return;
 const class_id = btn.getAttribute('data-class-id') || '';
 const msg = attMsgEl();
 try { const r = await window.sms.takeClassAttendance({ class_id, status: 'present' }); if (msg) msg.textContent = `Class attendance: ${r?.written ?? 0} marked present.`;
   await refresh();
 } catch (e) { if (msg) msg.textContent = 'Error: ' + (e?.message || e); }
});

// tab hooks for messages/finance/analytics
document.querySelectorAll('.tab').forEach((b)=>b.addEventListener('click',()=>{ if(b.dataset.tab==='messages') refreshMessages(); if(b.dataset.tab==='finance') refreshFinance(); if(b.dataset.tab==='analytics') refreshAnalytics(); }));

const attForm = document.querySelector('#attendanceForm');
if (attForm) attForm.addEventListener('submit', async (e) => {
 e.preventDefault();
 const fd = Object.fromEntries(new FormData(e.target).entries());
 try { await window.sms.createAttendance(fd); await refresh(); } catch (err) { showError(err); }
});

// gradebook export
document.querySelector('#exportCsv')?.addEventListener('click', async () => { try { await window.sms.exportGradebook('csv'); } catch (err) { showError(err); } });
document.querySelector('#exportXlsx')?.addEventListener('click', async () => { try { await window.sms.exportGradebook('xlsx'); } catch (err) { showError(err); } });

// import / export (migration) — SAFE atomic: dry-run + backup + no overwrite + no partial + no silent.
const ioType=()=>document.querySelector('#ioType')?.value||'students';
const ioMsg=(m)=>{const el=document.querySelector('#ioMsg'); if(el) el.textContent=m;};
const ioDryRun=()=>!!document.querySelector('#ioDryRun')?.checked;
const ioMode=()=>document.querySelector('#ioMode')?.value==='partial'?'partial':'reject-on-error';
function ioImportSummary(r){
 if(r.canceled) return 'canceled';
 const valid=(r.valid||[]).length; const written=r.written??0; const errs=(r.errors||[]).length;
 const total=r.total??(valid+errs); const dry=r.dryRun?'DRY-RUN (no writes); ':'';
 const backup=r.backupPath?` backup: ${r.backupPath}`:'';
 const mode=r.dryRun?'':'; no overwrite; no partial';
 return `${dry}valid ${valid}/${total}; written ${written}; ${errs} error(s)${mode}; no secrets${backup}`;
}
document.querySelector('#ioImport')?.addEventListener('click', async () => { try { const r=await window.sms.importSpreadsheet({type: ioType(), dryRun: ioDryRun(), mode: ioMode()}); ioMsg(ioImportSummary(r)); await refresh(); } catch(e){ ioMsg('Error: '+(e?.message||e)); } });
document.querySelector('#ioExport')?.addEventListener('click', async () => { try { const r=await window.sms.exportData({type: ioType()}); ioMsg(r.canceled?'canceled':`Exported ${r.count} (${r.type}).`); } catch(e){ ioMsg('Error: '+(e?.message||e)); } });
document.querySelector('#ioBackup')?.addEventListener('click', async () => { try { const r=await window.sms.exportBackup(); ioMsg(r.canceled?'canceled':'Backup saved.'); } catch(e){ ioMsg('Error: '+(e?.message||e)); } });

if (window.sms?.onError) window.sms.onError((err) => console.error('main error', err));

refresh();

// per-page import + export CSV (safe atomic; dry-run honored; no overwrite; no silent)
document.querySelectorAll('.io-import').forEach((btn)=>btn.addEventListener('click', async () => { const type=btn.dataset.type; try { const r=await window.sms.importSpreadsheet({type, dryRun: ioDryRun(), mode: ioMode()}); const m=document.querySelector('#ioMsg')||document.querySelector('#reportCardMsg'); if(m) m.textContent=ioImportSummary(r); await refresh(); } catch(e){ showError(e); } }));
document.querySelectorAll('.io-export').forEach((btn)=>btn.addEventListener('click', async () => { const type=btn.dataset.type; try { await window.sms.exportData({type}); } catch(e){ showError(e); } }));

// PASMS-HANDOFF: Pedalion roster export (pedalion.pasms.roster-import.v1)
document.querySelector('#exportPedalionRoster')?.addEventListener('click', async () => {
  const msg = document.querySelector('#exportPedalionRosterMsg');
  try {
    const r = await window.sms.exportData({ type: 'pedalion_roster' });
    if (msg) msg.textContent = r.canceled ? 'canceled' : `Pedalion roster JSON exported (${r.count ?? 0} students).`;
  } catch (e) { if (msg) msg.textContent = 'Error: ' + (e?.message || e); }
});

// PASMS-HANDOFF: validate/import Pedalion assignment export JSON
document.querySelector('#importPedalionAssignmentsFile')?.addEventListener('change', async (e) => {
  const msg = document.querySelector('#importPedalionAssignmentsMsg');
  const out = document.querySelector('#importPedalionAssignmentsResult');
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    const r = await window.sms.importPedalionAssignments(payload);
    const rows = Array.isArray(r.rows) ? r.rows : [];
    const persisted = typeof r.persisted === 'number' ? ` | persisted ${r.persisted}` : '';
    if (msg) msg.textContent = `Pedalion JSON ${r.status}: ${r.accepted}/${r.total} accepted${persisted}.`;
    if (out) out.textContent = rows.map(row => {
      const g = row.grade;
      const gtxt = g ? (g.grade_id ? ` grade=${g.letter||''}(${g.score_percent ?? ''}%)` : g.error ? ` grade_error=${g.error}` : g.reason ? ` grade_skipped=${g.reason}` : '') : '';
      return `${row.ok ? 'OK' : 'ERR'} ${row.assignment_id || '(no assignment id)'} student=${row.student_id || '(none)'} known_in_pasms=${row.known_in_pasms}${row.persisted ? ' persisted=yes' : (row.reason ? ` persisted=no(${row.reason})` : '')}${gtxt}${row.error ? ' - '+row.error : ''}`;
    }).join('\n');
  } catch (err) {
    if (msg) msg.textContent = 'Error: ' + (err?.message || err);
    if (out) out.textContent = '';
  } finally {
    e.target.value = '';
  }
});

// Generate Report Card (accumulative term score; academic only)
async function generateRC(exportCsv){
  const student_id=(document.querySelector('#rcStudent')?.value||'').trim();
  const term=(document.querySelector('#rcTerm')?.value||'').trim()||null;
  const msg=document.querySelector('#reportCardMsg');
  if(!student_id){ if(msg) msg.textContent='Enter a student ID.'; return; }
  try {
    const rc=await window.sms.generateReportCard({student_id, term, exportCsv});
    const body=document.querySelector('#reportCardBody');
    if(body){ setSafeHTML(body, (rc.subjects||[]).map((s)=>`<tr><td>${escapeHtml(s.subject_id)}</td><td>${s.count}</td><td>${s.accumulative_score_percent}</td><td>${escapeHtml(s.letter)}</td><td>${s.passed?'Pass':'Fail'}</td></tr>`).join('') + `<tr><th colspan="2">OVERALL</th><td>${rc.overall.accumulative_score_percent}</td><td>${escapeHtml(rc.overall.letter)}</td><td>${rc.overall.passed?'Pass':'Fail'}</td></tr>`); }
    if(msg) msg.textContent=`Accumulative ${term?('term '+term+' '):''}score ${rc.overall.accumulative_score_percent}% · ${rc.overall.letter} · academic only.`;
  } catch(e){ if(msg) msg.textContent='Error: '+(e?.message||e); }
}
document.querySelector('#genReportCard')?.addEventListener('click', ()=>generateRC(false));
document.querySelector('#genReportCardCsv')?.addEventListener('click', ()=>generateRC(true));

document.querySelector('#genReportCardGb')?.addEventListener('click', async () => {
  const student_id=(document.querySelector('#rcStudentGb')?.value||'').trim(); const term=(document.querySelector('#rcTermGb')?.value||'').trim()||null;
  if(!student_id) return;
  try { const rc=await window.sms.generateReportCard({student_id, term});
    const body=document.querySelector('#reportCardBody'); if(body){ setSafeHTML(body, (rc.subjects||[]).map((s)=>`<tr><td>${escapeHtml(s.subject_id)}</td><td>${s.count}</td><td>${s.accumulative_score_percent}</td><td>${escapeHtml(s.letter)}</td><td>${s.passed?'Pass':'Fail'}</td></tr>`).join('')+`<tr><th colspan="2">OVERALL</th><td>${rc.overall.accumulative_score_percent}</td><td>${escapeHtml(rc.overall.letter)}</td><td>${rc.overall.passed?'Pass':'Fail'}</td></tr>`); }
  } catch(e){ showError(e); }
});

// payroll
async function refreshPayroll(){ try{ const {payroll}=await window.sms.getPayroll({}); const b=document.querySelector('#payrollBody'); if(b) setSafeHTML(b, payroll.map(p=>`<tr><td>${escapeHtml(p.staff_name||p.staff_id)}</td><td>${money(p.gross_pay)}</td><td>${money(p.net_pay)}</td><td>${escapeHtml((p.linked_attendance_ids||[]).length)} linked_attendance_ids</td></tr>`).join('')||'<tr><td colspan="4" class="muted">No payroll. no payment; disbursement=not_processed; tax_withholding=not_calculated.</td></tr>'); }catch{} }
document.querySelector('#payCalc')?.addEventListener('click', async ()=>{ const msg=document.querySelector('#payMsg'); try{ const p=await window.sms.calculatePay({ staff_id:(document.querySelector('#payStaff')?.value||'').trim(), pay_type:document.querySelector('#payType')?.value||'salary', base_amount:Number(document.querySelector('#payBase')?.value||0), hours:Number(document.querySelector('#payHours')?.value||0), overtime_hours:Number(document.querySelector('#payOt')?.value||0), period_label:document.querySelector('#payPeriod')?.value||'' }); if(msg) msg.textContent=`Gross ${p.gross_pay} · Net ${p.net_pay} (no disbursement).`; await refreshPayroll(); }catch(e){ if(msg) msg.textContent='Error: '+(e?.message||e); } });
document.querySelector('#payExport')?.addEventListener('click', async ()=>{ try{ await window.sms.exportPayroll({}); }catch(e){ showError(e); } });
document.querySelector('#tuitionPay')?.addEventListener('click', async ()=>{ const msg=document.querySelector('#payMsg'); try{ await window.sms.recordTuitionPayment({ student_id:(document.querySelector('#tuitionStudent')?.value||'').trim(), amount:Number(document.querySelector('#tuitionAmount')?.value||0) }); if(msg) msg.textContent='Tuition payment recorded (no disbursement).'; await refreshFinance(); }catch(e){ if(msg) msg.textContent='Error: '+(e?.message||e); } });
document.querySelectorAll('.tab').forEach((b)=>b.addEventListener('click',()=>{ if(b.dataset.tab==='finance') refreshPayroll(); }));

// ---- Task 5 reconciliation view + server-only finance CSV/XLSX; no client role; no payment; no tax ----
async function runReconciliation() {
  const msg = document.querySelector('#reconMsg');
  const num = (sel) => { const v = Number(document.querySelector(sel)?.value || 0); return Number.isFinite(v) ? v : 0; };
  try {
    const r = await window.sms.getReconciliation({
      account: (document.querySelector('#reconAccount')?.value || '').trim(),
      opening: num('#reconOpening'),
      closing: num('#reconClosing'),
      period_start: (document.querySelector('#reconStart')?.value || '').trim(),
      period_end: (document.querySelector('#reconEnd')?.value || '').trim(),
      sourceLines: [], // external source lines supplied programmatically; no client role; no payment
    });
    if (msg) msg.textContent =
      `balanced ${r.balanced} · reconciling ${r.reconciling} · matched ${r.matched_count ?? (r.matched||[]).length} · unmatched ${r.unmatched_count ?? (r.unmatched||[]).length} · not forced to zero · disbursement=not_processed · tax_withholding=not_calculated · no payment`;
  } catch (e) { if (msg) msg.textContent = 'Error: ' + (e?.message || e); }
}
document.querySelector('#reconRun')?.addEventListener('click', runReconciliation);
// server-only finance CSV/XLSX (sms:exportData type=finance; flat scalar; no secrets; no payment/tax)
document.querySelector('#financeExportCsv')?.addEventListener('click', async () => { try { await window.sms.exportFinance({ format: 'csv' }); } catch (e) { showError(e); } });
document.querySelector('#financeExportXlsx')?.addEventListener('click', async () => { try { await window.sms.exportFinance({ format: 'xlsx' }); } catch (e) { showError(e); } });

// ============================ Task 6 renderer UX (accessible; escaped; no secrets; server-side role) ============================
// Balance filter; expense; vendor; staff onboarding (template/dry-run/backup); no payment; no disbursement; no tax; no real-auth claim.

// per-student / overall balance
document.querySelector('#finBalance')?.addEventListener('click', () => { refreshFinance((document.querySelector('#finStudentFilter')?.value || '').trim()); });

// ---- Expense (Task 4 createExpense; server-side `can`; no payment; no tax; no secrets; no self approval; round money 2; no negative) ----
const expenseForm = document.querySelector('#expenseForm');
if (expenseForm) expenseForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target).entries());
  fd.amount = round2(Number(fd.amount));
  if (!Number.isFinite(fd.amount)) { showError(new Error('invalid-argument: amount must be a finite number')); return; }
  try { await window.sms.createExpense(fd); e.target.reset(); await refreshExpenses(); } catch (err) { showError(err); }
});

// ---- Vendor (Task 4 createVendor; server-side `can`; no payment; no bank details; no secrets; flat scalar) ----
const vendorForm = document.querySelector('#vendorForm');
if (vendorForm) vendorForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target).entries());
  try { await window.sms.createVendor(fd); e.target.reset(); await refreshVendors(); } catch (err) { showError(err); }
});

// ---- Staff onboarding UX (Task1 createStaff/createTeacher + Task2 staff import; server-side role; NO secrets; NO real-auth) ----
const staffMsg = (m) => { const el = document.querySelector('#staffMsg'); if (el) el.textContent = m; };
const staffImportMsg = (m) => { const el = document.querySelector('#staffImportMsg'); if (el) el.textContent = m; };

// staff onboarding template (CSV; flat scalar; correct headers; NO secrets; sample has no secrets; no overwrite note)
const STAFF_TEMPLATE_COLS = ['teacher_id', 'name', 'subject_id', 'school_id', 'uid', 'email', 'role', 'status', 'employment', 'pay'];
const STAFF_TEMPLATE_SAMPLE = ['', 'Jane Doe', 'general', 'pacific-atlantic', '', 'jane.doe@example.org', 'teacher', 'active', 'full-time', ''];
function csvEscape(v) { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function staffTemplateCsv() {
  // header + one sample row; flat scalar; NO secrets; XLSX import uses the same headers; no class_id grade shape
  return STAFF_TEMPLATE_COLS.join(',') + '\r\n' + STAFF_TEMPLATE_SAMPLE.map(csvEscape).join(',') + '\r\n';
}
function downloadBlob(text, filename, mime) {
  // client-side download only; no network; no secrets; CSP-safe object URL revoked after click
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
document.querySelector('#staffTemplate')?.addEventListener('click', () => {
  downloadBlob(staffTemplateCsv(), 'staff-onboarding-template.csv', 'text/csv'); // no secrets
  // also offer a static anchor fallback
  const link = document.querySelector('#staffTemplateLink');
  if (link) { try { link.href = URL.createObjectURL(new Blob([staffTemplateCsv()], { type: 'text/csv' })); link.hidden = false; } catch {} }
  staffImportMsg('Staff template ready (CSV; no secrets).');
});
// XLSX staff template; same headers as CSV; flat scalar; no secrets; no class_id
document.querySelector('#staffTemplateXlsx')?.addEventListener('click', async () => {
  try {
    const { base64 } = await window.sms.staffTemplateXlsx();
    const bin = atob(base64); const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    downloadBlob(bytes, 'staff-onboarding-template.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    staffImportMsg('Staff template ready (XLSX; same headers as CSV; no secrets).');
  } catch (err) { staffImportMsg('Error: ' + (err?.message || err)); }
});

// add staff (server-side role check in main: staff.create; client-claimed role in form is data, never actor authz; no secrets; no real-auth)
const staffForm = document.querySelector('#staffForm');
if (staffForm) staffForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target).entries());
  try { await window.sms.createStaff(fd); e.target.reset(); staffMsg('Staff added (server-side role check; no secrets; no real-auth claim).'); await refresh(); }
  catch (err) { staffMsg('Error: ' + (err?.message || err)); }
});

// add school / organization (server-side role check in main: school.create; no secrets; school_id safe default; additive)
const schoolForm = document.querySelector('#schoolForm');
if (schoolForm) schoolForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target).entries());
  try { await window.sms.createSchool(fd); e.target.reset(); staffMsg('School added (server-side role check; no secrets).'); }
  catch (err) { staffMsg('Error: ' + (err?.message || err)); }
});

// import staff CSV/XLSX — atomic; dry-run; backup before write; no overwrite; no partial; no silent; no secrets; server-side role
document.querySelector('#staffImport')?.addEventListener('click', async () => {
  const dryRun = !!document.querySelector('#staffDryRun')?.checked;
  const mode = document.querySelector('#staffMode')?.value === 'partial' ? 'partial' : 'reject-on-error';
  try {
    const r = await window.sms.importSpreadsheet({ type: 'staff', dryRun, mode }); // no filePath -> main opens safe picker
    staffImportMsg(ioImportSummary(r) + ' · type=staff · no secrets');
    await refresh();
  } catch (err) { staffImportMsg('Error: ' + (err?.message || err)); }
});

// backup before write (sms:exportBackup; full local backup; no secrets); no overwrite
document.querySelector('#staffBackup')?.addEventListener('click', async () => {
  try { const r = await window.sms.exportBackup(); staffImportMsg(r.canceled ? 'canceled' : 'Backup saved. no secrets.'); }
  catch (err) { staffImportMsg('Error: ' + (err?.message || err)); }
});

// Canonical company logo remains visible; no hide-on-error fallback.

// Re-apply safe UI translations after renderer re-renders; unknown/school/user data remains unchanged.
let i18nApplying = false;
const i18nObserver = new MutationObserver(() => {
 if (i18nApplying || currentLang === 'en' && !document.documentElement.lang) return;
 i18nApplying = true;
 try { applyTranslations(); } finally { i18nApplying = false; }
});
i18nObserver.observe(document.body, { childList: true, subtree: true });
applyTranslations();

// ---- trusted backend (online) ----
// URLs are saved locally; the session lives in the main process (browser sign-in).
const trustedStatusEl = () => document.querySelector('#trustedStatus');
const setTrustedStatus = (text) => { const el = trustedStatusEl(); if (el) el.textContent = text; };

async function refreshTrusted() {
 if (!window.sms?.trustedConfigGet) return;
 try {
  const cfg = await window.sms.trustedConfigGet();
  const server = document.querySelector('#trustedServerUrl');
  const login = document.querySelector('#trustedLoginUrl');
  if (server) server.value = cfg.serverUrl || '';
  if (login) login.value = cfg.loginUrl || '';
  setTrustedStatus(cfg.signedIn ? 'Signed in to the trusted backend.' : 'Not signed in.');
  const btn = document.querySelector('#onlinePortalBtn');
  if (btn) btn.hidden = !cfg.signedIn;
 } catch (err) { setTrustedStatus('Error: ' + (err?.message || err)); }
}

document.querySelector('#trustedSave')?.addEventListener('click', async () => {
 try {
  await window.sms.trustedConfigSet({
   serverUrl: document.querySelector('#trustedServerUrl')?.value || '',
   loginUrl: document.querySelector('#trustedLoginUrl')?.value || '',
  });
  setTrustedStatus('Saved.');
  await refreshTrusted();
 } catch (err) { setTrustedStatus('Error: ' + (err?.message || err)); }
});

document.querySelector('#trustedSignIn')?.addEventListener('click', async () => {
 try {
  setTrustedStatus('Waiting for the browser sign-in…');
  await window.sms.trustedSignIn();
  setTrustedStatus('Signed in to the trusted backend.');
 } catch (err) { setTrustedStatus('Error: ' + (err?.message || err)); }
 await refreshTrusted();
});

const dockStatusEl = () => document.querySelector('#dockStatus');
let dockStatusTimer = null;
function showDockStatus(message) {
 const el = dockStatusEl();
 if (!el) return;
 el.textContent = message;
 clearTimeout(dockStatusTimer);
 dockStatusTimer = setTimeout(() => { el.textContent = ''; }, 3000);
}

async function signOutAccount() {
 try {
  await window.sms?.trustedSignOut?.();
  await refreshTrusted();
  setTrustedStatus('Signed out. You can sign in again from Settings.');
  showDockStatus('Signed out');
  return true;
 } catch (err) {
  setTrustedStatus('Error: ' + (err?.message || err));
  showDockStatus('Sign out failed');
  return false;
 }
}

document.querySelector('#trustedSignOut')?.addEventListener('click', signOutAccount);
document.querySelector('#logoutBtn')?.addEventListener('click', signOutAccount);

document.querySelector('#onlinePortalBtn')?.addEventListener('click', async () => {
 try { renderPortal(await window.sms.trustedParentPortal()); }
 catch (err) { setSafeHTML(document.querySelector('#portalView'), `<p class="muted">Error: ${escapeHtml(err?.message || err)}</p>`); }
});

refreshTrusted();

// ---- enroll a school (spreadsheet folder -> review -> trusted backend) ----
let enrollModel = null;
const setEnrollMsg = (text) => { const el = document.querySelector('#enrollSummary'); if (el) el.textContent = text; };

document.querySelector('#enrollAnalyze')?.addEventListener('click', async () => {
 try {
  const input = document.querySelector('#enrollFiles');
  const files = [...(input?.files || [])];
  if (!files.length) throw new Error('Choose the school folder first.');
  setEnrollMsg(`Reading ${files.length} file(s)…`);
  const items = [];
  for (const f of files) items.push({ path: f.webkitRelativePath || f.name, buffer: await f.arrayBuffer() });
  enrollModel = await window.sms.parseEnrollmentFiles(items);
  const nameInput = document.querySelector('#enrollSchoolName');
  const cityInput = document.querySelector('#enrollCity');
  if (!nameInput.value && enrollModel.school?.name) nameInput.value = enrollModel.school.name;
  if (!cityInput.value && enrollModel.school?.city) cityInput.value = enrollModel.school.city;
  setEnrollMsg(`${enrollModel.totals.students} students · ${enrollModel.totals.teachers} teachers · ${enrollModel.totals.classes} classes · ${enrollModel.issues.length} issue(s) to review`);
 } catch (err) { enrollModel = null; setEnrollMsg('Error: ' + (err?.message || err)); }
});

document.querySelector('#enrollSubmit')?.addEventListener('click', async () => {
 const out = document.querySelector('#enrollOut');
 try {
  if (!enrollModel) throw new Error('Read the spreadsheets first.');
  const email = document.querySelector('#enrollEmail').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter the school email.');
  const payload = {
   request_type: 'school_enrollment',
   school: { name: document.querySelector('#enrollSchoolName').value.trim(), city: document.querySelector('#enrollCity').value.trim() },
   account: { email },
   teachers: enrollModel.teachers,
   classes: enrollModel.classes.map((c) => ({ name: c.name, grade_level: c.grade_level, homeroom_teacher: c.homeroom_teacher })),
   students: enrollModel.students.map((s) => ({ name: s.name, class_id: s.class_id })),
  };
  setEnrollMsg('Submitting…');
  const res = await window.sms.submitEnrollment(payload);
  setEnrollMsg('Enrolled.');
  if (out) out.textContent = `${res.school_username || 'School'} created: ${res.counts?.students ?? 0} students, ${res.counts?.teachers ?? 0} teachers, ${res.counts?.classes ?? 0} classes. The school confirms ${email} and sets its password from the emailed link.`;
 } catch (err) { setEnrollMsg('Error: ' + (err?.message || err)); }
});

// Automated local JSON backup: manual "Backup now" uses sms:backupNow (server-side admin check; no secrets).
document.querySelector('#backupNowBtn')?.addEventListener('click', async () => {
 const msg = document.querySelector('#backupNowMsg');
 try {
  const r = await window.sms.backupNow();
  if (r && r.ok) msg.textContent = `Backup saved: ${(r.file || '').split('/').pop() || 'file'}; kept ${r.kept ?? 0} file(s).`;
  else msg.textContent = `Backup skipped: ${r && r.reason ? r.reason : 'no store file yet'}.`;
 } catch (err) { msg.textContent = 'Error: ' + (err?.message || err); }
});
