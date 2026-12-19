// Simple mobile renderer (module; runs after sms-shim).
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function refresh() {
 const s = await window.sms.snapshot();
 const c = s.counts || {};
 $('#counts').innerHTML = [['Classes', c.classes], ['Students', c.students], ['Teachers', c.teachers], ['Grades', c.grades], ['Attendance', c.attendance]]
 .map(([k, v]) => `<div class="card"><div class="num">${esc(v ?? 0)}</div><div class="lbl">${esc(k)}</div></div>`).join('');
}

// tab switching: every tab shows its panel (missing panels get an honest placeholder)
const PANELS = ['dashboard', 'roster', 'classes', 'attendance', 'grades', 'gradebook', 'portal', 'messages', 'finance', 'enroll'];
const main = $('#main');
for (const name of PANELS) {
 if (!document.getElementById(name)) {
  const section = document.createElement('section');
  section.id = name;
  section.className = 'panel';
  section.hidden = true;
  const h2 = document.createElement('h2');
  h2.textContent = name[0].toUpperCase() + name.slice(1);
  const p = document.createElement('p');
  p.className = 'muted';
  p.textContent = 'Not available on mobile yet - use the desktop app or the website.';
  section.append(h2, p);
  main.append(section);
 }
}
function show(name) {
 for (const p of PANELS) { const el = document.getElementById(p); if (el) el.hidden = p !== name; }
 document.querySelectorAll('.tab').forEach((x) => x.setAttribute('aria-current', x.dataset.tab === name ? 'page' : 'false'));
}
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));

// enrollment: school account + optional spreadsheet folder (Grading System / Progress Report).
import { collectSchoolEnrollment, configureWorkbookLibrary } from './vendor/school-enrollment-import.mjs';
import { makeDrawingStripper } from './vendor/workbook-repair.mjs';
configureWorkbookLibrary(window.ExcelJS);
const repairWorkbook = window.JSZip ? makeDrawingStripper(window.JSZip, { outputType: 'arraybuffer' }) : null;
let enrollmentModel = null;
const endpointInput = $('#en-endpoint');
endpointInput.value = localStorage.getItem('pasms-enroll-endpoint') || '';

// Parse a school folder into the review model (exported for tests).
export async function analyzeEnrollment(files = []) {
 const gradebookFiles = [];
 const progressFiles = [];
 for (const f of files) {
  const rel = f.path || f.name || '';
  if (!/\.(xlsx|xlsm|xls|xlsx_)$/i.test(rel)) continue;
  if (/template/i.test(rel.split('/').pop() || '')) continue;
  const buffer = f.buffer instanceof Uint8Array ? f.buffer : new Uint8Array(f.buffer);
  if (/progress\s*report/i.test(rel)) progressFiles.push({ path: rel, buffer });
  else gradebookFiles.push({ path: rel, buffer });
 }
 if (!gradebookFiles.length) throw new Error('No Grading System workbooks found in that folder.');
 return collectSchoolEnrollment({ gradebookFiles, progressFiles, repairWorkbook });
}

$('#en-folder').addEventListener('change', async (e) => {
 const parseMsg = (text) => { $('#en-parse').textContent = text; };
 const files = [...(e.target.files || [])];
 try {
  if (!files.length) { enrollmentModel = null; parseMsg(''); return; }
  parseMsg(`Reading ${files.length} file(s)…`);
  const items = [];
  for (const f of files) items.push({ path: f.webkitRelativePath || f.name, buffer: new Uint8Array(await f.arrayBuffer()) });
  const out = await analyzeEnrollment(items);
  enrollmentModel = out;
  if (!$('#en-school').value && out.school.name) $('#en-school').value = out.school.name;
  if (!$('#en-city').value && out.school.city) $('#en-city').value = out.school.city;
  parseMsg(`${out.totals.students} students · ${out.totals.teachers} teachers · ${out.totals.classes} classes (review them on the website before enrolling if anything looks wrong).`);
 } catch (err) { enrollmentModel = null; parseMsg('Error: ' + (err?.message || err)); }
});$('#enrollForm').addEventListener('submit', async (e) => {
 e.preventDefault();
 const msg = (text) => { $('#enrollMsg').textContent = text; };
 const base = endpointInput.value.trim().replace(/\/+$/, '');
 const isLocalDev = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/i.test(base);
 if (!/^https:\/\//.test(base) && !isLocalDev) { msg('Enter the enrollment server URL (https://...). HTTP is only allowed for localhost development.'); endpointInput.focus(); return; }
 localStorage.setItem('pasms-enroll-endpoint', base);
 const email = $('#en-email').value.trim();
 const schoolName = $('#en-school').value.trim();
 const city = $('#en-city').value.trim();
 if (schoolName.length > 200 || city.length > 120 || email.length > 254) { msg('One or more fields are too long.'); return; }
 msg('Enrolling…');
 try {
  const res = await fetch(base + '/v1/schools/enroll', {
   method: 'POST', headers: { 'content-type': 'application/json' },
   body: JSON.stringify({
    request_type: 'school_enrollment',
    school: { name: schoolName, city },
    account: { email },
    ...(enrollmentModel ? {
     teachers: enrollmentModel.teachers.map((x) => ({ name: x.name, subject_hint: x.subject_hint })),
     classes: enrollmentModel.classes.map((c) => ({ name: c.name, grade_level: c.grade_level, homeroom_teacher: c.homeroom_teacher })),
     students: enrollmentModel.students.map((s) => ({ name: s.name, class_id: s.class_id })),
    } : {}),
   }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { msg(`Enrollment failed (HTTP ${res.status}${body.error ? ': ' + body.error : ''}).`); return; }
  msg(`Enrolled ${body.school_username || 'school'} - confirm ${email} to sign in.`);
 } catch (err) { msg('Could not reach the server: ' + (err?.message || err)); }
});

if (window.sms) refresh(); else window.addEventListener('load', refresh);
