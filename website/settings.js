// Settings page: account facts from the signed-in session, page links, logout.
import { verifiedToken } from './session.js';
const $ = (id) => document.getElementById(id);
const API = window.PASMS_API_BASE || '';
const token = verifiedToken(); // '' when signed out, expired, or email unconfirmed (redirects)

function total(label, value) {
  const div = document.createElement('div');
  div.className = 'total';
  const strong = document.createElement('span');
  strong.textContent = String(value);
  div.append(strong, document.createTextNode(label));
  return div;
}

async function load() {
  const res = await fetch(`${API}/v1/schools/summary`, { headers: { authorization: `Bearer ${token}` } });
  if (res.status === 401) { sessionStorage.removeItem('pasms_id_token'); $('notSignedIn').hidden = false; return; }
  const body = await res.json();
  if (!res.ok) { $('notSignedIn').hidden = false; return; }
  $('settings').hidden = false;
  $('accountLine').textContent = `Signed in as ${sessionStorage.getItem('pasms_username') || ''} · school ${body.school_id}`;
  $('accountTotals').replaceChildren(
    total('Students', body.counts?.students ?? 0),
    total('Teachers', body.counts?.teachers ?? 0),
    total('Classes', body.counts?.classes ?? 0),
  );
}

$('passwordForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const passMsg = (text, ok = false) => { const n = $('passMsg'); n.textContent = text; n.classList.toggle('msg-ok', Boolean(ok)); n.classList.toggle('msg-err', Boolean(text) && !ok); };
  try {
    const res = await fetch(`${API}/v1/account/password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ current_password: $('curPass').value, new_password: $('newPass').value }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) { passMsg(`Could not change (HTTP ${res.status}${out.error ? ': ' + out.error : ''}).`); return; }
    passMsg('Password changed.', true);
    $('curPass').value = '';
    $('newPass').value = '';
  } catch (err) { passMsg(`Could not reach the server: ${String(err?.message || err)}`); }
});

$('requestDeletionBtn')?.addEventListener('click', async () => {
  const msg = (text, ok = false) => { const n = $('deletionMsg'); n.textContent = text; n.classList.toggle('msg-ok', ok); n.classList.toggle('msg-err', !ok && Boolean(text)); };
  if (!confirm('Request deletion of your school account and its data? The PASMS team will review and complete it.')) return;
  try {
    const res = await fetch(`${window.PASMS_API_BASE}/v1/account/deletion-request`, {
      method: 'POST', headers: { authorization: `Bearer ${token}` },
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) { msg(`Could not request deletion (HTTP ${res.status}${out.error ? ': ' + out.error : ''}).`); return; }
    msg(`Deletion requested${out.requested_at ? ' on ' + out.requested_at : ''}. The PASMS team will follow up.`, true);
  } catch (err) { msg(`Could not reach the server: ${String(err?.message || err)}`); }
});

$('logoutBtn').addEventListener('click', () => {
  sessionStorage.removeItem('pasms_id_token');
  sessionStorage.removeItem('pasms_username');
  location.href = 'login.html';
});

if (!token) $('notSignedIn').hidden = false; else load();
