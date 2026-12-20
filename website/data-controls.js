const $ = (id) => document.getElementById(id);
const msg = (t) => { const el = $('dataControlMsg'); if (el) el.textContent = t; };
const base = () => $('dataApiBase').value.trim().replace(/\/+$/, '');
const hdrs = () => ({ 'Authorization': 'Bearer ' + $('dataApiToken').value.trim() });
const exportBtn = $('btnExportData');
const deleteBtn = $('btnDeleteAccount');
if (exportBtn) exportBtn.onclick = async () => {
  if (!base() || !$('dataApiToken').value.trim()) return msg('Enter API base URL and ID token.');
  msg('Exporting...');
  try {
    const r = await fetch(base() + '/v1/account/export', { headers: hdrs() });
    const text = await r.text();
    if (!r.ok) return msg('Export failed: ' + r.status + ' ' + text.slice(0, 200));
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pasms-account-export.json';
    a.click();
    URL.revokeObjectURL(a.href);
    msg('Export downloaded.');
  } catch (e) { msg('Export failed: ' + (e && e.message ? e.message : e)); }
};
if (deleteBtn) deleteBtn.onclick = async () => {
  if (!base() || !$('dataApiToken').value.trim()) return msg('Enter API base URL and ID token.');
  if (!confirm('Delete this account? This cannot be undone.')) return;
  msg('Deleting...');
  try {
    const r = await fetch(base() + '/v1/account/delete', { method: 'POST', headers: { ...hdrs(), 'content-type': 'application/json' }, body: JSON.stringify({ confirm: true }) });
    const text = await r.text();
    if (!r.ok) return msg('Delete failed: ' + r.status + ' ' + text.slice(0, 200));
    msg('Account deleted/anonymized. ' + text.slice(0, 200));
  } catch (e) { msg('Delete failed: ' + (e && e.message ? e.message : e)); }
};
