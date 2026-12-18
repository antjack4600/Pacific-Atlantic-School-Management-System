// Portal page: one role-scoped view for school, teacher, student and parent.
// The server decides what each role may see; this page only renders it.
import { verifiedToken } from './session.js';
const $ = (id) => document.getElementById(id);
const API = window.PASMS_API_BASE || '';
const token = verifiedToken(); // '' when signed out, expired, or email unconfirmed (redirects)

function row(cells) {
  const tr = document.createElement('tr');
  for (const value of cells) { const td = document.createElement('td'); td.textContent = value ?? ''; tr.append(td); }
  return tr;
}
function total(label, value) {
  const div = document.createElement('div'); div.className = 'total';
  const span = document.createElement('span'); span.textContent = String(value);
  div.append(span, document.createTextNode(label)); return div;
}
function show(id, rows) {
  $(id).hidden = rows.length === 0;
  return rows;
}

async function load() {
  const res = await fetch(`${API}/v1/portal`, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 401) { $('portalSignIn').hidden = false; return; }
  const p = await res.json();
  if (!res.ok) { $('portalSignIn').hidden = false; $('portalSignIn').querySelector('p').textContent = `Could not load your portal: ${p.error || res.status}`; return; }
  $('portal').hidden = false;
  const titles = { school: 'School portal', teacher: 'Teacher portal', student: 'Your portal', parent: "Your child's portal" };
  $('portalTitle').textContent = titles[p.role] || 'Your portal';
  $('portalSub').textContent = p.role === 'student' || p.role === 'parent' ? 'Only your own records are shown.' : 'Everything in your school.';
  if (p.counts) $('portalTotals').replaceChildren(total('Students', p.counts.students), total('Teachers', p.counts.teachers), total('Classes', p.counts.classes));
  if (p.student) {
    $('portalStudent').hidden = false;
    $('portalStudent').textContent = `Student: ${p.student.name} (${p.student.student_id}) · class ${p.student.class_id || '—'} · username ${p.student.username || '—'}`;
  }
  show('portalClasses', (p.classes || []).map((c) => row([c.name, c.grade_level || '', c.student_count ?? ''])));
  $('portalClassRows').replaceChildren(...(p.classes || []).map((c) => row([c.name, c.grade_level || '', c.student_count ?? ''])));
  if (p.students) {
    $('portalStudents').hidden = false;
    $('portalStudentRows').replaceChildren(...p.students.map((s) => row([s.name, s.class_id, s.username])));
  }
  $('portalGrades').hidden = (p.grades || []).length === 0;
  $('portalGradeRows').replaceChildren(...(p.grades || []).map((g) => row([g.student_id, g.subject_id, String(g.score_percent), g.letter, g.term || ''])));
  $('portalAttendance').hidden = (p.attendance || []).length === 0;
  $('portalAttendanceRows').replaceChildren(...(p.attendance || []).map((a) => row([a.date, a.student_id, a.status])));
  $('portalMessages').hidden = (p.messages || []).length === 0;
  $('portalMessageRows').replaceChildren(...(p.messages || []).map((m) => row([m.created_at, m.from, m.to, m.kind, m.subject || '', m.body])));
  const fin = p.finance || { entries: [], totals: {} };
  $('portalFinance').hidden = (fin.entries || []).length === 0;
  $('portalFinanceTotals').textContent = `Charged ${fin.totals.charged ?? 0} · Paid ${fin.totals.paid ?? 0} · Balance ${fin.totals.balance ?? 0}`;
  $('portalFinanceRows').replaceChildren(...(fin.entries || []).map((r) => row([r.recorded_at, r.student_id, r.type, String(r.amount), r.category || '', r.note || ''])));
  const pay = p.payroll || [];
  $('portalPayroll').hidden = pay.length === 0;
  $('portalPayrollRows').replaceChildren(...pay.map((r) => row([r.payroll_id, r.staff_name || r.staff_id, r.period_label || '', r.pay_type, String(r.gross_pay), String(r.net_pay), r.approval_status])));
  const sa = p.staff_attendance || [];
  $('portalStaffAttendance').hidden = sa.length === 0;
  $('portalStaffAttRows').replaceChildren(...sa.map((a) => row([a.staff_id, a.check_in_at, a.check_out_at || 'open', String(a.hours)])));
  const an = p.analytics || {};
  $('portalAnalytics').hidden = !an.role;
  if (an.role === 'student' || an.role === 'parent') {
    const me = an.me || {};
    $('portalAnalyticsSummary').textContent = `Average ${me.average ?? '—'} · percentile ${me.percentile ?? '—'} · class average ${me.classAverage ?? '—'} · school average ${me.schoolAverage ?? '—'}`;
    $('portalAnalyticsTerms').hidden = (me.terms || []).length === 0;
    $('portalAnalyticsTermRows').replaceChildren(...(me.terms || []).map((t) => row([t.term, String(t.student ?? '—'), String(t.classAverage ?? '—'), String(t.schoolAverage ?? '—')])));
  } else if (an.role) {
    $('portalAnalyticsSummary').textContent = `School average ${an.school?.average ?? '—'} · pass rate ${an.school?.passRate ?? '—'} · attendance ${an.attendance?.presentRate ?? '—'}% · staffing ratio ${an.staffingRatio ?? '—'}`;
    $('portalAnalyticsClasses').hidden = (an.classes || []).length === 0;
    $('portalAnalyticsClassRows').replaceChildren(...(an.classes || []).map((c) => row([c.name, String(c.studentCount), String(c.gradeCount), String(c.average ?? '—'), String(c.passRate ?? '—')])));
  }
}

if (!token) $('portalSignIn').hidden = false; else load();
