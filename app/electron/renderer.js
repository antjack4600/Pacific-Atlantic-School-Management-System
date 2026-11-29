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

if (window.sms?.onError) window.sms.onError((err) => console.error('main error', err));

refresh();
