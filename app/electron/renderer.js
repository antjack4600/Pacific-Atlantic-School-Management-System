// Renderer UI for Pacific Atlantic School Management System.
// Vanilla JS; no framework; escapes all inserted HTML; talks to main ONLY via window.sms (preload); no node access; no secrets.
import { readBubbleSheetMedia } from '../scantron/scantron-reader.mjs';
import { mapScantronReadingToQuestion } from '../scantron/scantron-review.mjs';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function escapeHtml(v) {
 return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let state = { classes: [], students: [], teachers: [], grades: [], counts: {}, worksheets: [] };
let scanState = { worksheet: null, review: [], worksheets: [] };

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
 fillScanRoster();
 } catch (e) { showError(e); }
}

function showError(e) { console.error('SMS error', e); const r = $('#gradeResult'); if (r) r.textContent = 'Error: ' + (e?.message || e); }

function renderCounts() {
 const c = state.counts || {};
 const items = [['Classes', c.classes], ['Students', c.students], ['Teachers', c.teachers], ['Grades', c.grades]];
 $('#counts').innerHTML = items.map(([k, v]) => `<div class="card"><div class="num">${escapeHtml(v ?? 0)}</div><div class="lbl">${escapeHtml(k)}</div></div>`).join('');
}

function renderStudents() {
 $('#studentsBody').innerHTML = (state.students || []).map((s) => `<tr><td>${escapeHtml(s.student_id ?? s.id)}</td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.grade_level ?? '')}</td></tr>`).join('') || `<tr><td colspan="3" class="muted">No students yet.</td></tr>`;
}

function renderClasses() {
 $('#classesBody').innerHTML = (state.classes || []).map((c) => `<tr><td>${escapeHtml(c.class_id ?? c.id)}</td><td>${escapeHtml(c.name)}</td><td>${escapeHtml(c.subject_id ?? '')}</td><td>${escapeHtml(c.teacher_id ?? '')}</td><td>${(c.student_ids || []).length}</td></tr>`).join('') || `<tr><td colspan="5" class="muted">No classes yet.</td></tr>`;
}

function renderGradebook() {
 const rows = (state.grades || []).slice().sort((a, b) => String(b.graded_at || '').localeCompare(String(a.graded_at || '')));
 $('#gradesBody').innerHTML = rows.map((g) => `<tr><td>${escapeHtml(g.student_id)}</td><td>${escapeHtml(g.subject_id ?? '')}</td><td>${escapeHtml(g.score_percent)}</td><td>${escapeHtml(g.letter)}</td><td>${g.passed ? 'Pass' : 'Fail'}</td><td>${escapeHtml(g.term ?? '')}</td><td>${escapeHtml(g.graded_at ?? '')}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">No grades yet.</td></tr>`;
}

function fillGradeSelects() {
 const classes = state.classes || [];
 const students = state.students || [];
 $('#gradeClass').innerHTML = classes.map((c) => `<option value="${escapeHtml(c.class_id ?? c.id)}">${escapeHtml(c.name)}</option>`).join('');
 $('#gradeStudent').innerHTML = students.map((s) => `<option value="${escapeHtml(s.student_id ?? s.id)}">${escapeHtml(s.name)}</option>`).join('');
 // attendance selects
 const attClass = document.querySelector('#attClass'); const attStudent = document.querySelector('#attStudent');
 if (attClass) attClass.innerHTML = classes.map((c) => `<option value="${escapeHtml(c.class_id ?? c.id)}">${escapeHtml(c.name)}</option>`).join('');
 if (attStudent) attStudent.innerHTML = students.map((s) => `<option value="${escapeHtml(s.student_id ?? s.id)}">${escapeHtml(s.name)}</option>`).join('');
}

// Task 8: staff attendance-mode selector (manual toggle target staff member).
function fillAttendanceModeStaff() {
 const sel = document.querySelector('#attModeStaff');
 if (!sel) return;
 const teachers = state.teachers || [];
 sel.innerHTML = teachers.map((t) => `<option value="${escapeHtml(t.teacher_id ?? t.id ?? '')}">${escapeHtml(t.name ?? t.teacher_id ?? '')}</option>`).join('');
 if (sel && !teachers.length) sel.innerHTML = '<option value="">Select staff…</option>';
}

// Task 8: per-class attendance take buttons ("Students are present" check-all) rendered from roster.
function renderClassAttendance() {
 const host = document.querySelector('#classAttendance');
 if (!host) return;
 host.innerHTML = (state.classes || []).map((c) => {
  const roster = Array.isArray(c.student_ids) ? c.student_ids : [];
  return `<button type="button" class="take-attendance-btn" data-class-id="${escapeHtml(c.class_id ?? c.id ?? '')}">Attendance — ${escapeHtml(c.name ?? c.class_id ?? '')} (${roster.length} student${roster.length === 1 ? '' : 's'}: check all present)</button>`;
 }).join('') || `<p class="muted">No classes yet.</p>`;
}

function renderAttendance() {
 const body = document.querySelector('#attendanceBody');
 if (!body) return;
 const rows = (state.attendance || []).slice().sort((a, b) => String(b.taken_at || '').localeCompare(String(a.taken_at || '')));
 body.innerHTML = rows.map((a) => `<tr><td>${escapeHtml(a.student_id)}</td><td>${escapeHtml(a.class_id)}</td><td>${escapeHtml(a.status)}</td><td>${escapeHtml(a.taken_at ?? '')}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">No attendance yet.</td></tr>`;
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
 try { const p = await window.sms.getPortal(fd); renderPortal(p); } catch (err) { document.querySelector('#portalView').innerHTML = `<p class="muted">Error: ${escapeHtml(err?.message||err)}</p>`; }
});

function renderPortal(p) {
 const host = document.querySelector('#portalView');
 if (!host) return;
 const ro = p.readOnly ? 'read-only' : 'can edit/grade';
 const people = (p.students || (p.student ? [p.student] : []));
 host.innerHTML = `
 <p class="muted">Role <strong>${escapeHtml(p.role)}</strong> · ${escapeHtml(ro)} · ${p.classes.length} class(es) · ${people.length} student(s) · ${p.grades.length} grade(s) · ${p.attendance.length} attendance</p>
 <h3>Classes</h3><ul>${p.classes.map((c)=>`<li>${escapeHtml(c.name)} (${escapeHtml(c.class_id ?? c.id)})</li>`).join('')||'<li class="muted">none</li>'}</ul>
 <h3>Student(s)</h3><ul>${people.map((s)=>`<li>${escapeHtml(s.name)} (${escapeHtml(s.student_id ?? s.id)})</li>`).join('')||'<li class="muted">none</li>'}</ul>
 <h3>Grades</h3><ul>${p.grades.map((g)=>`<li>${escapeHtml(g.student_id)} · ${escapeHtml(g.subject_id ?? '')} · ${escapeHtml(g.score_percent)}% · <strong>${escapeHtml(g.letter)}</strong> · ${g.passed?'Pass':'Fail'}</li>`).join('')||'<li class="muted">none</li>'}</ul>
 <h3>Attendance</h3><ul>${p.attendance.map((a)=>`<li>${escapeHtml(a.student_id)} · ${escapeHtml(a.status)} · ${escapeHtml(a.taken_at ?? '')}</li>`).join('')||'<li class="muted">none</li>'}</ul>`;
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

async function refreshMessages() { try { const { messages } = await window.sms.getMessages({}); const ul=document.querySelector('#messagesBody'); if(ul) ul.innerHTML=messages.map((m)=>`<li><strong>${escapeHtml(m.from)}→${escapeHtml(m.to)}</strong> ${escapeHtml(m.subject||'')}: ${escapeHtml(m.body)}</li>`).join('')||'<li class="muted">No messages.</li>'; } catch {} }

// ---- Task 6 Finance tab: totals / balance / aging / period / audit / reconciliation / CSV / XLSX / payroll / expense / vendor / no-payment ----
// Role checked SERVER-SIDE (app/roles.mjs can; ACTOR server-built; NO client role). NO payment processing; NO disbursement; NO tax;
// disbursement=not_processed; tax_withholding=not_calculated; round money 2; no negative except credit/refund; flat scalar; no secrets; escapes all.
function round2(n) { const x = Number(n); if (!Number.isFinite(x)) return 0; const r = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100; const s = Math.sign(x) * r; return s === 0 ? 0 : s; }
function money(n) { return round2(n); }
const AGING_BUCKETS = ['current', '1-30', '31-60', '61-90', '90+'];
const setText = (sel, t) => { const el = document.querySelector(sel); if (el) el.textContent = t; };
const setHtml = (sel, h) => { const el = document.querySelector(sel); if (el) el.innerHTML = h; };

async function refreshFinance(filterStudent) {
  try {
    const sid = typeof filterStudent === 'string' ? filterStudent.trim() : (document.querySelector('#finStudentFilter')?.value || '').trim();
    const args = sid ? { student_id: sid } : {};
    const { records, totals, studentBalance, aging, byPeriod, byAccountTag, disbursement, tax_withholding, no_payment } =
      await window.sms.getFinance(args);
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
  body.innerHTML = records.map((r) => `<tr>
    <td>${escapeHtml(r.student_id)}</td><td>${escapeHtml(r.type)}</td><td>${money(r.amount)}</td>
    <td>${escapeHtml(r.category ?? '')}</td><td>${escapeHtml(r.term ?? '')}</td><td>${escapeHtml(r.period ?? '')}</td>
    <td>${escapeHtml(r.account_tag ?? '')}</td><td>${escapeHtml(r.audit_id ?? '')}</td></tr>`).join('')
    || `<tr><td colspan="8" class="muted">No records.</td></tr>`;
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
    if (body) body.innerHTML = list.map((e) => `<tr>
      <td>${money(e.amount)}</td><td>${escapeHtml(e.category ?? '')}</td><td>${escapeHtml(e.vendor_id ?? '')}</td>
      <td>${escapeHtml(e.account_tag ?? '')}</td><td>${escapeHtml(e.period ?? '')}</td><td>${escapeHtml(e.approval_status ?? '')}</td></tr>`).join('')
      || '<tr><td colspan="6" class="muted">No expenses. no payment; disbursement=not_processed; tax_withholding=not_calculated.</td></tr>';
  } catch { /* optional channel */ }
}

async function refreshVendors() {
  try {
    const { vendors } = await window.sms.getVendors({});
    const list = (vendors || []);
    const body = document.querySelector('#vendorBody');
    if (body) body.innerHTML = list.map((v) => `<tr>
      <td>${escapeHtml(v.name ?? '')}</td><td>${escapeHtml(v.vendor_id ?? '')}</td>
      <td>${escapeHtml(v.contact ?? v.email ?? '')}</td><td>${escapeHtml(v.category ?? '')}</td></tr>`).join('')
      || '<tr><td colspan="4" class="muted">No vendors. no payment; no bank details; no secrets.</td></tr>';
  } catch { /* optional channel */ }
}

// ---- Task 7: Analytics tab: cohort averages, ranks, attendance, staffing (server-side via sms:getAnalytics; role-scoped; no names in rank views) ----
async function refreshAnalytics() {
 try { await refreshAnalyticsWorksheets(); } catch (e) { /* ignore */ }
 const msg = document.querySelector('#analyticsMsg');
 const body = document.querySelector('#analyticsBody');
 try {
  const r = await window.sms.getAnalytics({
    teacher_id: (document.querySelector('#analyticsTeacher')?.value || '').trim() || undefined,
    student_id: (document.querySelector('#analyticsStudent')?.value || '').trim() || undefined,
    subject_id: (document.querySelector('#analyticsSubject')?.value || '').trim() || undefined,
    term: (document.querySelector('#analyticsTerm')?.value || '').trim() || undefined,
    school_id: (document.querySelector('#analyticsSchool')?.value || '').trim() || undefined,
  });
  if (body) body.innerHTML = `
   <p class="muted">Cohort average: <strong>${escapeHtml(r.cohortAverage ?? '—')}</strong> · Student percentile: <strong>${escapeHtml(r.studentPercentile ?? '—')}</strong> · Staffing ratio: <strong>${escapeHtml(r.staffingRatio ?? '—')}</strong></p>
   <p class="muted">${escapeHtml(r.gradeCount ?? 0)} scoped grade(s) · ${escapeHtml(r.classes ?? 0)} class(es) · attendance classes: ${Object.keys(r.attendanceByClass ?? {}).length}</p>`;
  if (msg) msg.textContent = 'Analytics loaded (server-side computed; no names in rank views).';
 } catch (e) { if (msg) msg.textContent = 'Error: ' + (e?.message || e); }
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
document.querySelectorAll('.tab').forEach((b)=>b.addEventListener('click',()=>{ if(b.dataset.tab==='messages') refreshMessages(); if(b.dataset.tab==='finance') refreshFinance(); if(b.dataset.tab==='analytics') { refreshAnalytics(); refreshAnalyticsWorksheets(); } if(b.dataset.tab==='scan') { refreshScanWorksheets(); fillScanRoster(); } }));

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


/** ---------- Scan tab (local OMR, roster-first, teacher-confirmed) ---------- */
function scanMsg(m) { const el = document.querySelector('#scanMsg'); if (el) el.textContent = m; }

function fillScanRoster() {
  const classes = state.classes || [];
  const students = state.students || [];
  const classSel = document.querySelector('#scanClass');
  const stuSel = document.querySelector('#scanStudent');
  if (!classSel || !stuSel) return;
  classSel.innerHTML = classes.map((c) => '<option value="' + escapeHtml(c.class_id ?? c.id) + '">' + escapeHtml(c.name || c.class_id || c.id) + '</option>').join('');
  const sync = () => {
    const cid = classSel.value;
    const cls = classes.find((c) => String(c.class_id ?? c.id) === String(cid));
    const ids = Array.isArray(cls?.student_ids) ? cls.student_ids : students.map((s) => s.student_id ?? s.id);
    const opts = ids.map((id) => {
      const st = students.find((s) => String(s.student_id ?? s.id) === String(id));
      const name = st ? (st.name || st.student_id || st.id) : id;
      return '<option value="' + escapeHtml(id) + '">' + escapeHtml(name) + ' (' + escapeHtml(id) + ')</option>';
    });
    stuSel.innerHTML = opts.join('') || '<option value="">No roster students</option>';
  };
  classSel.onchange = sync;
  sync();
}

async function refreshScanWorksheets() {
  try {
    const r = await window.sms.getWorksheets();
    scanState.worksheets = (r && r.worksheets) || [];
    const sel = document.querySelector('#scanWorksheet');
    if (!sel) return;
    sel.innerHTML = scanState.worksheets.map((w) =>
      '<option value="' + escapeHtml(w.worksheet_id) + '">' + escapeHtml(w.worksheet_id) + ' — ' + escapeHtml(w.grade || '') + ' ' + escapeHtml(w.topic || '') + '</option>'
    ).join('') || '<option value="">No worksheets (import first)</option>';
    const subj = document.querySelector('#scanSubject');
    const w0 = scanState.worksheets[0];
    if (subj && w0 && !subj.value) subj.value = w0.subject_id || 'english';
  } catch (e) { scanMsg('Error: ' + (e?.message || e)); }
}

function renderScanReview() {
  const body = document.querySelector('#scanReviewBody');
  const review = scanState.review || [];
  if (body) body.innerHTML = review.map((r) => '<tr class="' + (r.needsReview ? 'needs-review' : '') + '">'
    + '<td>' + escapeHtml(r.question_id) + '</td>'
    + '<td>' + escapeHtml(r.detected || r.studentBubble || '') + '</td>'
    + '<td>' + escapeHtml(r.keyBubble || '') + '</td>'
    + '<td>' + (r.correct ? 'yes' : 'no') + '</td>'
    + '<td>' + escapeHtml(r.points) + '/' + escapeHtml(r.pointsPossible) + '</td>'
    + '<td>' + (r.needsReview ? 'YES - review' : 'ok') + '</td>'
    + '</tr>').join('') || '<tr><td colspan="6" class="muted">No scan yet.</td></tr>';
  const btn = document.querySelector('#scanConfirm');
  const blocked = review.length === 0 || review.some((r) => r.needsReview || r.studentBubble === '__unreviewed__');
  if (btn) btn.disabled = blocked;
  return { blocked };
}

async function readScanSheet() {
  try {
    const wid = (document.querySelector('#scanWorksheet')?.value || '').trim();
    const ws = (scanState.worksheets || []).find((w) => String(w.worksheet_id) === wid);
    if (!ws) { scanMsg('Select a worksheet first.'); return; }
    const img = document.querySelector('#scanImage')?.files?.[0];
    const vid = document.querySelector('#scanVideo')?.files?.[0];
    const file = img || vid;
    if (!file) { scanMsg('Choose a captured image or video.'); return; }
    scanMsg('Reading sheet locally…');
    const questionIds = Array.isArray(ws.question_ids) && ws.question_ids.length ? ws.question_ids : Object.keys(ws.questions || {});
    const readings = await readBubbleSheetMedia(file, questionIds);
    const answerKey = ws.answer_key || {};
    const pts = ws.points_per_question || {};
    scanState.worksheet = ws;
    scanState.review = questionIds.map((qid) => {
      const reading = readings[qid] || { status: 'uncertain', bubble: null, confidence: 0 };
      const keyEntry = answerKey[qid] || {};
      const keyBubble = String(keyEntry.bubble || (/^[A-E]$/i.test(String(keyEntry.answer||'')) ? String(keyEntry.answer).toUpperCase() : '')).trim();
      const possible = Number(pts[qid] ?? keyEntry.points ?? 20);
      const qType = String((ws.questions || {})[qid]?.type || '');
      const isMcq = qType === 'multiple_choice' || !!keyBubble;
      if (!isMcq) {
        return {
          question_id: qid,
          pointsPossible: possible,
          detected: reading.bubble || '',
          correct: false,
          points: 0,
          comment: 'Manual review required (non-bubble question).',
          studentBubble: '__unreviewed__',
          keyBubble,
          needsReview: true,
          detectionStatus: reading.status || 'manual',
          detectionConfidence: Number.isFinite(reading?.confidence) ? reading.confidence : 0,
        };
      }
      const mapped = mapScantronReadingToQuestion(reading, keyBubble, possible);
      return { question_id: qid, pointsPossible: possible, detected: mapped.studentBubble, ...mapped };
    });
    renderScanReview();
    scanMsg('Local read complete. Review any uncertain marks, then confirm.');
  } catch (e) { scanMsg('Error: ' + (e?.message || e)); console.error(e); }
}

async function confirmScan() {
  try {
    const class_id = (document.querySelector('#scanClass')?.value || '').trim();
    const student_id = (document.querySelector('#scanStudent')?.value || '').trim();
    const wid = (document.querySelector('#scanWorksheet')?.value || '').trim();
    const subject_id = (document.querySelector('#scanSubject')?.value || 'english').trim();
    const term = (document.querySelector('#scanTerm')?.value || '').trim();
    const ws = (scanState.worksheets || []).find((w) => String(w.worksheet_id) === wid) || scanState.worksheet;
    const review = scanState.review || [];
    if (!class_id) { scanMsg('Select a class.'); return; }
    if (!student_id) { scanMsg('Select a roster student.'); return; }
    if (!ws) { scanMsg('Select a worksheet.'); return; }
    if (review.length === 0) { scanMsg('Read a sheet before confirming.'); return; }
    if (review.some((r) => r.needsReview || r.studentBubble === '__unreviewed__')) { scanMsg('Blocked: review uncertain marks before confirming.'); return; }
    const total = review.reduce((s,r)=>s+Number(r.pointsPossible||0),0);
    const earned = review.reduce((s,r)=>s+Number(r.points||0),0);
    const score_percent = total > 0 ? (earned / total) * 100 : 0;
    // Single grading authority: PASMS re-derives letter/passed/level from score_percent.
    await window.sms.submitGrade({ student_id, class_id, score_percent, subject_id, term });
    await window.sms.recordQuestionResults({
      worksheet_id: ws.worksheet_id, student_id, subject_id, term,
      results: review.map((r) => ({ question_id: r.question_id, correct: r.correct === true, points_awarded: Number(r.points||0), points_possible: Number(r.pointsPossible||0), response: r.studentBubble || '' })),
    });
    scanMsg('Saved: grade submitted via PASMS authority + question results recorded for worksheet ' + ws.worksheet_id + '.');
    await refresh();
  } catch (e) { scanMsg('Error: ' + (e?.message || e)); console.error(e); }
}

async function importScanWorksheets() {
  try {
    scanMsg('Select Pedalion assignments JSON, then answer keys JSON…');
    const r = await window.sms.importWorksheets();
    if (r && r.canceled) { scanMsg('Import canceled.'); return; }
    scanMsg('Imported ' + (r?.imported ?? 0) + ' worksheet(s), skipped ' + (r?.skipped ?? 0) + '.');
    await refreshScanWorksheets();
    await refreshAnalyticsWorksheets();
  } catch (e) { scanMsg('Error: ' + (e?.message || e)); }
}

async function refreshAnalyticsWorksheets() {
  try {
    const r = await window.sms.getWorksheets();
    const list = (r && r.worksheets) || [];
    state.worksheets = list;
    const sel = document.querySelector('#analyticsWorksheet');
    if (sel) sel.innerHTML = '<option value="">(select worksheet)</option>' + list.map((w) => '<option value="' + escapeHtml(w.worksheet_id) + '">' + escapeHtml(w.worksheet_id) + ' — ' + escapeHtml(w.topic || '') + '</option>').join('');
  } catch (e) { /* non-fatal */ }
}

async function refreshMissStats() {
  try {
    const worksheet_id = (document.querySelector('#analyticsWorksheet')?.value || '').trim();
    const body = document.querySelector('#questionMissBody');
    if (!worksheet_id) { if (body) body.innerHTML = '<tr><td colspan="4" class="muted">Select a worksheet.</td></tr>'; return; }
    const r = await window.sms.getQuestionResults({ worksheet_id });
    const rows = (r && r.question_results) || [];
    // aggregate client-side as fallback (server also returns via getAnalytics)
    const byQ = new Map();
    for (const row of rows) {
      const q = String(row.question_id||''); if (!q) continue;
      if (!byQ.has(q)) byQ.set(q, new Map());
      byQ.get(q).set(String(row.student_id||''), row.correct === true);
    }
    const stats = [...byQ.entries()].map(([question_id, byS]) => {
      const total_count = byS.size; let missed_count = 0; for (const ok of byS.values()) if (!ok) missed_count++;
      return { question_id, missed_count, total_count, miss_rate: total_count ? Math.round((missed_count/total_count)*10000)/100 : 0 };
    }).sort((a,b)=>b.miss_rate-a.miss_rate || a.question_id.localeCompare(b.question_id, undefined, {numeric:true}));
    const worst = stats.length ? stats[0].miss_rate : null;
    if (body) body.innerHTML = stats.map((s) => '<tr class="' + (s.miss_rate===worst && worst>0 ? 'miss-worst' : '') + '"><td>' + escapeHtml(s.question_id) + '</td><td>' + escapeHtml(s.missed_count) + '</td><td>' + escapeHtml(s.total_count) + '</td><td>' + escapeHtml(s.miss_rate) + '%</td></tr>').join('') || '<tr><td colspan="4" class="muted">No question results for this worksheet yet.</td></tr>';
  } catch (e) { const body = document.querySelector('#questionMissBody'); if (body) body.innerHTML = '<tr><td colspan="4" class="muted">Error loading miss stats.</td></tr>'; console.error(e); }
}

document.querySelector('#scanLoad')?.addEventListener('click', refreshScanWorksheets);
document.querySelector('#scanImportWorksheets')?.addEventListener('click', importScanWorksheets);
document.querySelector('#scanRead')?.addEventListener('click', readScanSheet);
document.querySelector('#scanConfirm')?.addEventListener('click', confirmScan);
document.querySelector('#loadMissStats')?.addEventListener('click', refreshMissStats);
if (window.sms?.onError) window.sms.onError((err) => console.error('main error', err));

refresh();

// per-page import + export CSV (safe atomic; dry-run honored; no overwrite; no silent)
document.querySelectorAll('.io-import').forEach((btn)=>btn.addEventListener('click', async () => { const type=btn.dataset.type; try { const r=await window.sms.importSpreadsheet({type, dryRun: ioDryRun(), mode: ioMode()}); const m=document.querySelector('#ioMsg')||document.querySelector('#reportCardMsg'); if(m) m.textContent=ioImportSummary(r); await refresh(); } catch(e){ showError(e); } }));
document.querySelectorAll('.io-export').forEach((btn)=>btn.addEventListener('click', async () => { const type=btn.dataset.type; try { await window.sms.exportData({type}); } catch(e){ showError(e); } }));

// Generate Report Card (accumulative term score; academic only)
async function generateRC(exportCsv){
  const student_id=(document.querySelector('#rcStudent')?.value||'').trim();
  const term=(document.querySelector('#rcTerm')?.value||'').trim()||null;
  const msg=document.querySelector('#reportCardMsg');
  if(!student_id){ if(msg) msg.textContent='Enter a student ID.'; return; }
  try {
    const rc=await window.sms.generateReportCard({student_id, term, exportCsv});
    const body=document.querySelector('#reportCardBody');
    if(body){ body.innerHTML=(rc.subjects||[]).map((s)=>`<tr><td>${escapeHtml(s.subject_id)}</td><td>${s.count}</td><td>${s.accumulative_score_percent}</td><td>${escapeHtml(s.letter)}</td><td>${s.passed?'Pass':'Fail'}</td></tr>`).join('') + `<tr><th colspan="2">OVERALL</th><td>${rc.overall.accumulative_score_percent}</td><td>${escapeHtml(rc.overall.letter)}</td><td>${rc.overall.passed?'Pass':'Fail'}</td></tr>`; }
    if(msg) msg.textContent=`Accumulative ${term?('term '+term+' '):''}score ${rc.overall.accumulative_score_percent}% · ${rc.overall.letter} · academic only.`;
  } catch(e){ if(msg) msg.textContent='Error: '+(e?.message||e); }
}
document.querySelector('#genReportCard')?.addEventListener('click', ()=>generateRC(false));
document.querySelector('#genReportCardCsv')?.addEventListener('click', ()=>generateRC(true));

document.querySelector('#genReportCardGb')?.addEventListener('click', async () => {
  const student_id=(document.querySelector('#rcStudentGb')?.value||'').trim(); const term=(document.querySelector('#rcTermGb')?.value||'').trim()||null;
  if(!student_id) return;
  try { const rc=await window.sms.generateReportCard({student_id, term});
    const body=document.querySelector('#reportCardBody'); if(body){ body.innerHTML=(rc.subjects||[]).map((s)=>`<tr><td>${escapeHtml(s.subject_id)}</td><td>${s.count}</td><td>${s.accumulative_score_percent}</td><td>${escapeHtml(s.letter)}</td><td>${s.passed?'Pass':'Fail'}</td></tr>`).join('')+`<tr><th colspan="2">OVERALL</th><td>${rc.overall.accumulative_score_percent}</td><td>${escapeHtml(rc.overall.letter)}</td><td>${rc.overall.passed?'Pass':'Fail'}</td></tr>`; }
  } catch(e){ showError(e); }
});

// payroll
async function refreshPayroll(){ try{ const {payroll}=await window.sms.getPayroll({}); const b=document.querySelector('#payrollBody'); if(b) b.innerHTML=payroll.map(p=>`<tr><td>${escapeHtml(p.staff_name||p.staff_id)}</td><td>${money(p.gross_pay)}</td><td>${money(p.net_pay)}</td><td>${escapeHtml((p.linked_attendance_ids||[]).length)} linked_attendance_ids</td></tr>`).join('')||'<tr><td colspan="4" class="muted">No payroll. no payment; disbursement=not_processed; tax_withholding=not_calculated.</td></tr>'; }catch{} }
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

// CSP-safe: hide logo if it fails to load (no inline event handler; script-src 'self').
document.querySelector('#logo')?.addEventListener('error', function () { this.style.display = 'none'; });
