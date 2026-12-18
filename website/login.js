// School account login against Firebase Auth (REST, no SDK).
// Username -> synthetic email via app/school-auth.mjs. The id token is kept in
// sessionStorage only; it is never displayed.
import { loginEmailFor, validateSchoolLogin } from '../app/school-auth.mjs';
import { validatePassword } from '../app/school-accounts.mjs';
import { decodeClaims, needsEmailConfirmation } from './session.js';

const $ = (id) => document.getElementById(id);

// Loopback hand-off for the desktop app: only an exact 127.0.0.1 origin is accepted.
function redirectToLoopback(idToken) {
  const params = new URLSearchParams(location.search);
  const redirect = params.get('redirect_uri') || '';
  const state = params.get('state') || '';
  if (!idToken || !/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(redirect)) return false;
  location.replace(`${redirect}callback#state=${encodeURIComponent(state)}&id_token=${encodeURIComponent(idToken)}`);
  return true;
}

const msg = (text, ok = false) => {
  const node = $('loginMsg');
  node.textContent = text;
  node.classList.toggle('msg-ok', Boolean(ok));
  node.classList.toggle('msg-err', Boolean(text) && !ok);
};

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const identifier = $('li-user').value.trim();
  const password = $('li-pass').value;
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
  const check = isEmail ? validatePassword(password) : validateSchoolLogin({ username: identifier, password });
  if (!check.ok) { msg(check.errors.join('; ')); return; }
  let loginEmail;
  try { loginEmail = loginEmailFor(identifier); } catch (e) { msg(String(e?.message || e)); return; }
  if (!window.PASMS_AUTH_API_KEY) { msg('No auth API key configured (set window.PASMS_AUTH_API_KEY).'); return; }
  msg('Signing in…');
  try {
    const res = await fetch(`${window.PASMS_AUTH_URL}/accounts:signInWithPassword?key=${encodeURIComponent(window.PASMS_AUTH_API_KEY)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: loginEmail, password, returnSecureToken: true }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = body?.error?.message || `HTTP ${res.status}`;
      msg(/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(code) ? 'Wrong username or password.' : `Sign-in failed: ${code}`);
      return;
    }
    // A real school email must be confirmed before the account is usable.
    if (body.emailVerified === false && body.email && !String(body.email).endsWith('@schools.pasms.local')) {
      $('verifyGate').hidden = false;
      $('verifyEmail').textContent = body.email;
      $('loginMsg').textContent = '';
      $('verifySend').onclick = async () => {
        $('verifyMsg').textContent = 'Sending…';
        try {
          const r = await fetch(`${window.PASMS_AUTH_URL}/accounts:sendOobCode?key=${encodeURIComponent(window.PASMS_AUTH_API_KEY)}`, {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ requestType: 'VERIFY_EMAIL', idToken: body.idToken }),
          });
          $('verifyMsg').textContent = r.ok ? 'Confirmation email sent. Check your inbox.' : 'Could not send the email right now.';
        } catch { $('verifyMsg').textContent = 'Could not reach the sign-in service.'; }
      };
      return;
    }
    sessionStorage.setItem('pasms_id_token', body.idToken);
    sessionStorage.setItem('pasms_username', identifier);
    $('li-pass').value = '';
    // Desktop app sign-in (loopback): hand the id token back to 127.0.0.1 only.
    // The token travels in the fragment so it is never sent to a web server.
    if (redirectToLoopback(body.idToken)) return;
    msg(`Welcome ${identifier}.`, true);
    $('loginForm').hidden = true;
    $('sessionOut').hidden = false;
    $('sessionName').textContent = identifier;
    $('dashboardLink').hidden = false;
  } catch (err) {
    msg(`Could not reach the sign-in service: ${String(err?.message || err)}`);
  }
});

const existing = sessionStorage.getItem('pasms_username');
if (existing) {
  const claims = decodeClaims(sessionStorage.getItem('pasms_id_token') || '');
  if (redirectToLoopback(sessionStorage.getItem('pasms_id_token'))) {
    // already signed in: hand the current session to the desktop app
  } else if (needsEmailConfirmation(claims)) {
    $('verifyGate').hidden = false;
    $('verifyEmail').textContent = claims.email;
    $('loginMsg').textContent = '';
  } else {
    $('loginForm').hidden = true;
    $('sessionOut').hidden = false;
    $('sessionName').textContent = existing;
    $('dashboardLink').hidden = false;
  }
} else if (new URLSearchParams(location.search).get('verify') === '1') {
  msg('Confirm your email first - open the link we sent you, then log in again.');
}

$('logoutBtn')?.addEventListener('click', () => {
  sessionStorage.removeItem('pasms_id_token');
  sessionStorage.removeItem('pasms_username');
  location.reload();
});
