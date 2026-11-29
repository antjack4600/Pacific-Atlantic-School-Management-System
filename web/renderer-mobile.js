// Simple mobile renderer (module; runs after sms-shim).
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function refresh() {
  const s = await window.sms.snapshot();
  const c = s.counts || {};
  $('#counts').innerHTML = [['Classes', c.classes], ['Students', c.students], ['Teachers', c.teachers], ['Grades', c.grades], ['Attendance', c.attendance]]
    .map(([k, v]) => `<div class="card"><div class="num">${esc(v ?? 0)}</div><div class="lbl">${esc(k)}</div></div>`).join('');
}

document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => x.setAttribute('aria-current', x === b ? 'page' : 'false'));
  // mobile scaffold: dashboard live; other sections scaffolded
}));

if (window.sms) refresh(); else window.addEventListener('load', refresh);
