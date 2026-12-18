// Staff onboarding page: template download, dry-run preview, all-or-nothing import.
// Requires a school-account id token in sessionStorage (set by login.js).
import { verifiedToken } from './session.js';
const $ = (id) => document.getElementById(id);
const API = window.PASMS_API_BASE || '';
const token = verifiedToken(); // '' when signed out, expired, or email unconfirmed (redirects)

const msg = (text, ok = false) => {
  const node = $('onbMsg');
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

const readFile = () => new Promise((resolve, reject) => {
  const file = $('staffFile').files[0];
  if (!file) { reject(new Error('Choose a CSV file first.')); return; }
  file.text().then(resolve, reject);
});

async function post(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status}${out.error ? ': ' + out.error : ''}${out.message ? ' - ' + out.message : ''}`);
  return out;
}

async function loadSchool() {
  const res = await fetch(`${API}/v1/schools/summary`, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 401) { sessionStorage.removeItem('pasms_id_token'); $('notSignedIn').hidden = false; return; }
  if (!res.ok) return;
  const body = await res.json();
  $('schoolLine').textContent = `Signed in as ${sessionStorage.getItem('pasms_username') || ''} · school ${body.school_id}`;
  $('onboarding').hidden = false;
}

$('templateBtn').addEventListener('click', async () => {
  try {
    const res = await fetch(`${API}/v1/onboarding/staff/template`, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([await res.text()], { type: 'text/csv' }));
    a.download = 'staff-onboarding-template.csv';
    a.click();
    msg('Template ready.', true);
  } catch (err) { msg(`Could not get the template: ${String(err?.message || err)}`); }
});

$('previewForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const csv = await readFile();
    const out = await post('/v1/onboarding/staff/preview', { csv });
    $('previewTotals').textContent = `${out.total} rows · ${out.valid} valid · ${out.errors} with errors (nothing written)`;
    $('previewRows').replaceChildren(...out.rows.map((r) => row([String(r.line), r.teacher_id, r.name, r.subject_id, r.ok ? 'yes' : 'no', r.errors.join('; ')])));
    msg(out.errors === 0 ? 'Preview clean. Ready to import.' : 'Fix the rows with errors before importing.', out.errors === 0);
  } catch (err) { msg(`Could not preview: ${String(err?.message || err)}`); }
});

$('importBtn').addEventListener('click', async () => {
  try {
    const csv = await readFile();
    const out = await post('/v1/onboarding/staff', { csv });
    $('credRows').replaceChildren(...out.credentials.map((c) => row([c.name, c.username, c.password])));
    msg(`Onboarded ${out.added}. Save the one-time passwords now - they are shown once.`, true);
    $('previewRows').replaceChildren();
    $('previewTotals').textContent = '';
    $('staffFile').value = '';
  } catch (err) { msg(`Could not import: ${String(err?.message || err)}`); }
});

if (!token) $('notSignedIn').hidden = false; else loadSchool();
