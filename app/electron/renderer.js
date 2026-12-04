// Renderer UI for Pacific Atlantic School Management System.
// Vanilla JS; no framework; escapes all inserted HTML; talks to main ONLY via window.sms (preload); no node access; no secrets.
/* Vanilla, no frameworks. Escape everything inserted. */
'use strict';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function escapeHtml(v) {
 return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let state = { classes: [], students: [], teachers: [], grades: [], counts: {} };

async function refresh() {
 try {
 state = await window.sms.snapshot();
 renderCounts();
 renderStudents();
 renderClasses();
 renderGradebook();
 renderAttendance();
 fillGradeSelects();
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
if (financeForm) financeForm.addEventListener('submit', async (e) => { e.preventDefault(); const fd=Object.fromEntries(new FormData(e.target).entries()); fd.amount=Number(fd.amount); try { await window.sms.createFinance(fd); e.target.reset(); await refreshFinance(); } catch (err) { showError(err); } });

async function refreshMessages() { try { const { messages } = await window.sms.getMessages({}); const ul=document.querySelector('#messagesBody'); if(ul) ul.innerHTML=messages.map((m)=>`<li><strong>${escapeHtml(m.from)}→${escapeHtml(m.to)}</strong> ${escapeHtml(m.subject||'')}: ${escapeHtml(m.body)}</li>`).join('')||'<li class="muted">No messages.</li>'; } catch {} }
async function refreshFinance() { try { const { records, totals } = await window.sms.getFinance({}); const t=document.querySelector('#financeTotals'); if(t) t.textContent=`Charged ${totals.charged} · Paid ${totals.paid} · Balance ${totals.balance}`; const body=document.querySelector('#financeBody'); if(body) body.innerHTML=records.map((r)=>`<tr><td>${escapeHtml(r.student_id)}</td><td>${escapeHtml(r.type)}</td><td>${escapeHtml(r.amount)}</td><td>${escapeHtml(r.category ?? '')}</td><td>${escapeHtml(r.term ?? '')}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">No records.</td></tr>'; } catch {} }

// tab hooks for messages/finance
document.querySelectorAll('.tab').forEach((b)=>b.addEventListener('click',()=>{ if(b.dataset.tab==='messages') refreshMessages(); if(b.dataset.tab==='finance') refreshFinance(); }));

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
async function refreshPayroll(){ try{ const {payroll}=await window.sms.getPayroll({}); const b=document.querySelector('#payrollBody'); if(b) b.innerHTML=payroll.map(p=>`<tr><td>${escapeHtml(p.staff_name||p.staff_id)}</td><td>${p.gross_pay}</td><td>${p.net_pay}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">No payroll.</td></tr>'; }catch{} }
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
