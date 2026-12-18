// School dashboard after login: summary + credential changes.
// Requires a school-account id token in sessionStorage (set by login.js).
import { verifiedToken } from './session.js';
const $ = (id) => document.getElementById(id);
const API = window.PASMS_API_BASE || '';
const token = verifiedToken(); // '' when signed out, expired, or email unconfirmed (redirects)

const msg = (text, ok = false) => {
  const node = $('credMsg');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

function row(cells) {
  const tr = document.createElement('tr');
  for (const value of cells) {
    const td = document.createElement('td');
    td.textContent = value ?? '';
    tr.append(td);
  }
  return tr;
}

function total(label, value) {
  const div = document.createElement('div');
  div.className = 'total';
  const strong = document.createElement('span');
  strong.textContent = String(value);
  div.append(strong, document.createTextNode(label));
  return div;
}

const gradeMsg = (text, ok = false) => {
  const node = $('gradeMsg');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

const attMsg = (text, ok = false) => {
  const node = $('attMsg');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

async function loadAttendance() {
  const res = await fetch(`${API}/v1/attendance`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return;
  const { attendance } = await res.json();
  $('dashAttendance').replaceChildren(...attendance.map((a) => row([a.date, a.student_id, a.class_id, a.status])));
}

async function loadGrades() {
  const res = await fetch(`${API}/v1/gradebook`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return;
  const { grades } = await res.json();
  $('dashGrades').replaceChildren(...grades.map((g) => row([g.student_id, g.subject_id, String(g.score_percent), g.letter, g.term || ''])));
}

const rosterMsg = (text, ok = false) => {
  const node = $('rosterMsg');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

const messageStatus = (text, ok = false) => {
  const node = $('msgStatus');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

const userLabels = new Map();
const labelFor = (id) => userLabels.get(id) || id;
const studentLabels = new Map();
const labelStudent = (id) => studentLabels.get(id) || id;

const finMsg = (text, ok = false) => {
  const node = $('finMsg');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

async function loadFinance() {
  const res = await fetch(`${API}/v1/finance`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return;
  const out = await res.json();
  const t = out.totals || {};
  $('financeTotals').textContent = `Charged ${t.charged ?? 0} · Paid ${t.paid ?? 0} · Credited ${t.credited ?? 0} · Refunded ${t.refunded ?? 0} · Balance ${t.balance ?? 0}`;
  $('dashFinance').replaceChildren(...(out.entries || []).map((r) => row([r.recorded_at, labelStudent(r.student_id), r.type, String(r.amount), r.category || '', r.term || '', r.note || ''])));
}

const payMsg = (text, ok = false) => {
  const node = $('payMsg');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

async function loadPayroll() {
  const res = await fetch(`${API}/v1/payroll`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return;
  const { payroll } = await res.json();
  $('dashPayroll').replaceChildren(...payroll.map((r) => row([r.payroll_id, r.staff_name || r.staff_id, r.period_label || '', r.pay_type, String(r.gross_pay), String(r.net_pay), r.approval_status])));
}

const saMsg = (text, ok = false) => {
  const node = $('saMsg');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

async function loadStaffAttendance() {
  const res = await fetch(`${API}/v1/staff-attendance`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return;
  const { staff_attendance } = await res.json();
  $('dashStaffAtt').replaceChildren(...staff_attendance.map((a) => {
    const tr = row([labelFor(a.staff_id), a.check_in_at, a.check_out_at || 'open', String(a.hours)]);
    const td = document.createElement('td');
    if (!a.check_out_at) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn ghost btn-sm'; btn.textContent = 'Check out';
      btn.addEventListener('click', async () => {
        try {
          const out = await api('/v1/staff-attendance/check-out', { attendance_id: a.attendance_id });
          saMsg(out.status === 'duplicate' ? 'Already checked out (duplicate).' : `Checked out: ${out.hours} hours.`, out.status !== 'duplicate');
          await loadStaffAttendance();
        } catch (e) { saMsg(`Could not check out: ${String(e?.message || e)}`); }
      });
      td.append(btn);
    }
    tr.append(td);
    return tr;
  }));
}

async function loadMessages() {
  const res = await fetch(`${API}/v1/messages`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return;
  const { messages } = await res.json();
  $('dashMessages').replaceChildren(...messages.map((m) => row([m.created_at, labelFor(m.from), labelFor(m.to), m.kind, m.subject || '', m.body])));
}

async function api(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status}${out.error ? ': ' + out.error : ''}`);
  return out;
}

function render(summary) {
  $('dashboard').hidden = false;
  $('schoolLine').textContent = `Signed in as ${sessionStorage.getItem('pasms_username') || ''} · school ${summary.school_id}`;
  $('schoolTotals').replaceChildren(total('Students', summary.counts.students), total('Teachers', summary.counts.teachers), total('Classes', summary.counts.classes));
  $('dashTeachers').replaceChildren(...summary.teachers.map((t) => row([t.name, t.subject_id, t.username])));
  $('dashClasses').replaceChildren(...summary.classes.map((c) => row([c.name, c.grade_level || '', c.student_count ?? ''])));
  $('dashStudents').replaceChildren(...summary.students.map((s) => {
    const tr = row([s.name, s.class_id, s.username]);
    const td = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn ghost btn-sm'; btn.textContent = 'Remove';
    btn.addEventListener('click', async () => {
      try { await api('/v1/roster/students/remove', { student_id: s.student_id }); rosterMsg(`Removed ${s.name}.`, true); await load(); }
      catch (e) { rosterMsg(`Could not remove: ${String(e?.message || e)}`); }
    });
    td.append(btn); tr.append(td);
    return tr;
  }));
  const classSelect = $('newStudentClass');
  classSelect.replaceChildren(...summary.classes.map((c) => { const o = document.createElement('option'); o.value = c.class_id; o.textContent = c.name; return o; }));
  $('attClass').replaceChildren(...summary.classes.map((c) => { const o = document.createElement('option'); o.value = c.class_id; o.textContent = c.name; return o; }));
  $('attStudent').replaceChildren(...summary.students.map((s) => { const o = document.createElement('option'); o.value = s.student_id; o.textContent = `${s.name} (${s.student_id})`; return o; }));
  if (!$('attDate').value) $('attDate').value = new Date().toISOString().slice(0, 10);
  const gradeStudent = $('gradeStudent');
  gradeStudent.replaceChildren(...summary.students.map((s) => { const o = document.createElement('option'); o.value = s.student_id; o.textContent = `${s.name} (${s.student_id})`; return o; }));
  const target = $('credTarget');
  target.replaceChildren();
  const options = [
    { id: summary.school_account_id || '', label: 'School account' },
    ...summary.teachers.map((t) => ({ id: t.user_id, label: `Teacher: ${t.name}` })),
    ...summary.students.map((s) => ({ id: s.user_id, label: `Student: ${s.name}` })),
  ].filter((o) => o.id);
  for (const o of options) {
    const opt = document.createElement('option');
    opt.value = o.id;
    opt.textContent = o.label;
    target.append(opt);
  }
  userLabels.clear();
  userLabels.set(summary.school_account_id || '', 'School account');
  for (const t of summary.teachers) userLabels.set(t.user_id, `Teacher: ${t.name}`);
  for (const s of summary.students) userLabels.set(s.user_id, `Student: ${s.name}`);
  for (const p of summary.parents || []) userLabels.set(p.user_id, `Parent: ${p.name}`);
  $('msgTo').replaceChildren(...[...userLabels].filter(([id]) => id).map(([id, label]) => { const o = document.createElement('option'); o.value = id; o.textContent = label; return o; }));
  const noStudent = document.createElement('option'); noStudent.value = ''; noStudent.textContent = 'No student';
  $('msgStudent').replaceChildren(noStudent, ...summary.students.map((s) => { const o = document.createElement('option'); o.value = s.student_id; o.textContent = `${s.name} (${s.student_id})`; return o; }));
  studentLabels.clear();
  for (const s of summary.students) studentLabels.set(s.student_id, s.name);
  $('finStudent').replaceChildren(...summary.students.map((s) => { const o = document.createElement('option'); o.value = s.student_id; o.textContent = `${s.name} (${s.student_id})`; return o; }));
  $('payStaff').replaceChildren(...summary.teachers.filter((t) => t.user_id).map((t) => { const o = document.createElement('option'); o.value = t.user_id; o.textContent = `${t.name} (${t.username || t.user_id})`; return o; }));
  const saOptions = [
    ...(summary.school_account_id ? [{ id: summary.school_account_id, label: 'School account' }] : []),
    ...summary.teachers.filter((t) => t.user_id).map((t) => ({ id: t.user_id, label: `Teacher: ${t.name}` })),
  ];
  $('saStaff').replaceChildren(...saOptions.map((o) => { const opt = document.createElement('option'); opt.value = o.id; opt.textContent = o.label; return opt; }));
  $('rcStudent').replaceChildren(...summary.students.map((s) => { const o = document.createElement('option'); o.value = s.student_id; o.textContent = `${s.name} (${s.student_id})`; return o; }));
}

async function load() {
  try {
    const res = await fetch(`${API}/v1/schools/summary`, { headers: { authorization: `Bearer ${token}` } });
    if (res.status === 401) { sessionStorage.removeItem('pasms_id_token'); $('notSignedIn').hidden = false; return; }
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    render(body);
    await Promise.all([loadGrades(), loadAttendance(), loadMessages(), loadFinance(), loadPayroll(), loadStaffAttendance()]);
  } catch (e) {
    $('notSignedIn').hidden = false;
    $('notSignedIn').querySelector('p').textContent = `Could not load your school: ${String(e?.message || e)}`;
  }
}

if (!token) $('notSignedIn').hidden = false; else load();

$('credForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  msg('Saving…');
  try {
    const res = await fetch(`${API}/v1/accounts/credentials`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ target_user_id: $('credTarget').value, new_username: $('credUser').value.trim(), new_password: $('credPass').value }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { msg(`Could not save (HTTP ${res.status}${body.error ? ': ' + body.error : ''}).`); return; }
    msg(`Saved. New username: ${body.username}.`, true);
    $('credUser').value = '';
    $('credPass').value = '';
    await load();
  } catch (err) {
    msg(`Could not reach the server: ${String(err?.message || err)}`);
  }
});

$('addStudentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/v1/roster/students', { name: $('newStudentName').value.trim(), class_id: $('newStudentClass').value });
    rosterMsg('Student added.', true);
    $('newStudentName').value = '';
    await load();
  } catch (err) { rosterMsg(`Could not add student: ${String(err?.message || err)}`); }
});

$('addClassForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/v1/roster/classes', { name: $('newClassName').value.trim(), grade_level: $('newClassGrade').value.trim() });
    rosterMsg('Class added.', true);
    $('newClassName').value = ''; $('newClassGrade').value = '';
    await load();
  } catch (err) { rosterMsg(`Could not add class: ${String(err?.message || err)}`); }
});

$('attendanceForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const out = await api('/v1/attendance', {
      class_id: $('attClass').value, student_id: $('attStudent').value,
      status: $('attStatus').value, date: $('attDate').value,
    });
    attMsg(out.status === 'conflict' ? `Not changed: ${out.existing_status} already marked (requested ${out.requested_status}).` : out.status === 'duplicate' ? 'Already marked today (duplicate).' : 'Attendance marked.', out.status === 'created');
    await loadAttendance();
  } catch (err) { attMsg(`Could not mark attendance: ${String(err?.message || err)}`); }
});

$('gradeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const out = await api('/v1/gradebook/grades', {
      student_id: $('gradeStudent').value,
      subject_id: $('gradeSubject').value.trim(),
      score_percent: Number($('gradeScore').value),
      term: $('gradeTerm').value.trim(),
    });
    gradeMsg(`Grade recorded: ${out.score_percent}% -> ${out.letter} (${out.passed ? 'passed' : 'not passed'}).`, true);
    $('gradeScore').value = '';
    await loadGrades();
  } catch (err) { gradeMsg(`Could not record grade: ${String(err?.message || err)}`); }
});

$('messageForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const out = await api('/v1/messages', {
      to_user_id: $('msgTo').value,
      kind: $('msgKind').value,
      subject: $('msgSubject').value.trim(),
      body: $('msgBody').value.trim(),
      student_id: $('msgStudent').value || undefined,
    });
    messageStatus(`Message sent (${out.message_id}).`, true);
    $('msgSubject').value = '';
    $('msgBody').value = '';
    await loadMessages();
  } catch (err) { messageStatus(`Could not send: ${String(err?.message || err)}`); }
});

$('financeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const out = await api('/v1/finance', {
      student_id: $('finStudent').value,
      amount: Number($('finAmount').value),
      type: $('finType').value,
      category: $('finCategory').value.trim(),
      term: $('finTerm').value.trim(),
      note: $('finNote').value.trim(),
    });
    finMsg(`Recorded ${out.type} ${out.amount}.`, true);
    $('finAmount').value = '';
    $('finNote').value = '';
    await loadFinance();
  } catch (err) { finMsg(`Could not record: ${String(err?.message || err)}`); }
});

$('payrollForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const hours = $('payHours').value === '' ? undefined : Number($('payHours').value);
    const out = await api('/v1/payroll', {
      staff_id: $('payStaff').value,
      pay_type: $('payType').value,
      base_amount: Number($('payBase').value),
      hours,
      period_label: $('payPeriod').value.trim(),
    });
    payMsg(`Pay recorded: gross ${out.gross_pay}, net ${out.net_pay} (no payment, no tax).`, true);
    $('payBase').value = ''; $('payHours').value = '';
    await loadPayroll();
  } catch (err) { payMsg(`Could not record pay: ${String(err?.message || err)}`); }
});

$('staffAttForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const out = await api('/v1/staff-attendance/check-in', { staff_id: $('saStaff').value });
    saMsg(out.status === 'duplicate' ? 'Already checked in (duplicate).' : 'Checked in.', out.status !== 'duplicate');
    await loadStaffAttendance();
  } catch (err) { saMsg(`Could not check in: ${String(err?.message || err)}`); }
});

$('reportForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const rcMsg = (text, ok = false) => { const n = $('rcMsg'); n.textContent = text; n.classList.toggle('msg-ok', Boolean(ok)); n.classList.toggle('msg-err', Boolean(text) && !ok); };
  const term = $('rcTerm').value.trim();
  const qs = new URLSearchParams({ student_id: $('rcStudent').value, ...(term ? { term } : {}) });
  try {
    const res = await fetch(`${API}/v1/report-card?${qs}`, { headers: { authorization: `Bearer ${token}` } });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) { rcMsg(`Could not build (HTTP ${res.status}${out.error ? ': ' + out.error : ''}).`); return; }
    const rc = out.report_card;
    $('rcOverall').textContent = `Overall ${rc.overall.accumulative_score_percent}% · ${rc.overall.letter} · ${rc.overall.passed ? 'passed' : 'not passed'} · ${rc.overall.grades_counted} grades (${rc.based_on})`;
    $('rcSubjects').replaceChildren(...rc.subjects.map((s) => row([s.subject_id, String(s.count), String(s.accumulative_score_percent), s.letter, String(s.passed), s.level])));
    const link = $('rcDownload');
    link.href = URL.createObjectURL(new Blob([out.csv], { type: 'text/csv' }));
    link.hidden = false;
    rcMsg('Report card built.', true);
  } catch (err) { rcMsg(`Could not reach the server: ${String(err?.message || err)}`); }
});

$('exportForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ioMsg = (text, ok = false) => { const n = $('ioMsg'); n.textContent = text; n.classList.toggle('msg-ok', Boolean(ok)); n.classList.toggle('msg-err', Boolean(text) && !ok); };
  try {
    const type = $('exportType').value;
    const classId = $('exportClassId') ? $('exportClassId').value.trim() : '';
    const termId = $('exportTermId') ? $('exportTermId').value.trim() : '';
    // PASMS-HANDOFF: Pedalion roster export (pedalion.pasms.roster-import.v1)
    const url = type === 'pedalion_roster'
      ? `${API}/v1/export/pedalion-roster?class_id=${encodeURIComponent(classId)}&term_id=${encodeURIComponent(termId)}`
      : `${API}/v1/export?type=${encodeURIComponent(type)}`;
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (type === 'pedalion_roster') {
      const json = await res.json();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' }));
      a.download = 'pasms-pedalion-roster.json';
      a.click();
      ioMsg('Pedalion roster JSON ready.', true);
    } else {
      const text = await res.text();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
      a.download = `${type}.csv`;
      a.click();
      ioMsg('Export ready.', true);
    }
  } catch (err) { ioMsg(`Could not export: ${String(err?.message || err)}`); }
});

$('importForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ioMsg = (text, ok = false) => { const n = $('ioMsg'); n.textContent = text; n.classList.toggle('msg-ok', Boolean(ok)); n.classList.toggle('msg-err', Boolean(text) && !ok); };
  const file = $('importFile').files[0];
  if (!file) { ioMsg('Choose a CSV file first.'); return; }
  try {
    const csv = await file.text();
    const out = await api('/v1/import/grades', { csv });
    ioMsg(`Imported ${out.imported} grades.`, true);
    $('importFile').value = '';
    await loadGrades();
  } catch (err) { ioMsg(`Could not import: ${String(err?.message || err)}`); }
});

// PASMS-HANDOFF: validate/import Pedalion assignment export JSON
$('importPedalionForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ioMsg = (text, ok = false) => { const n = $('ioMsg'); n.textContent = text; n.classList.toggle('msg-ok', Boolean(ok)); n.classList.toggle('msg-err', Boolean(text) && !ok); };
  const result = $('pedalionImportResult');
  result.textContent = '';
  const file = $('importPedalionFile').files[0];
  if (!file) { ioMsg('Choose a Pedalion JSON file first.'); return; }
  try {
    const payload = JSON.parse(await file.text());
    const out = await api('/v1/import/pedalion-assignments', payload);
    const rows = Array.isArray(out.rows) ? out.rows : [];
    const lines = rows.map(r => {
      const g = r.grade;
      const gtxt = g ? (g.grade_id ? ` grade=${g.letter||''}(${g.score_percent ?? ''}%)` : g.error ? ` grade_error=${g.error}` : g.reason ? ` grade_skipped=${g.reason}` : '') : '';
      return `${r.ok ? 'OK' : 'ERR'} ${r.assignment_id || '(no assignment id)'} student=${r.student_id || '(none)'} known_in_pasms=${r.known_in_pasms}${r.persisted ? ' persisted=yes' : (r.reason ? ` persisted=no(${r.reason})` : '')}${gtxt}${r.error ? ' - '+r.error : ''}`;
    });
    const persisted = typeof out.persisted === 'number' ? ` | persisted ${out.persisted}` : '';
    result.textContent = `Status: ${out.status} | accepted ${out.accepted}/${out.total}${persisted}\n` + lines.join('\n');
    ioMsg(`Pedalion JSON ${out.status}: ${out.accepted}/${out.total} accepted${persisted}.`, out.accepted === out.total);
    $('importPedalionFile').value = '';
  } catch (err) { ioMsg(`Could not validate/import Pedalion JSON: ${String(err?.message || err)}`); }
});

$('logoutBtn').addEventListener('click', () => {
  sessionStorage.removeItem('pasms_id_token');
  sessionStorage.removeItem('pasms_username');
  location.href = 'login.html';
});
