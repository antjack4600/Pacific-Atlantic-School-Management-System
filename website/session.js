// Shared website session guard: token presence, expiry and email verification.
// The token stays in sessionStorage for the life of the tab; nothing here is
// persisted elsewhere. School accounts with a real email must confirm it before
// using the app (Firebase sets email_verified in the ID token).

const TOKEN_KEY = 'pasms_id_token';
const NAME_KEY = 'pasms_username';
const SYNTHETIC_DOMAIN = '@schools.pasms.local';

export function decodeClaims(idToken) {
 try {
  const part = String(idToken || '').split('.')[1] || '';
  const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
  return JSON.parse(json);
 } catch { return null; }
}

export function clearSession(storage = globalThis.sessionStorage) {
 storage?.removeItem(TOKEN_KEY);
 storage?.removeItem(NAME_KEY);
}

/** True when the account has a real (non-synthetic) email that is not confirmed yet. */
export function needsEmailConfirmation(claims) {
 const email = String(claims?.email || '');
 return Boolean(email) && !email.endsWith(SYNTHETIC_DOMAIN) && claims?.email_verified === false;
}

/**
 * The usable ID token for this page, or ''.
 * Clears an expired token; sends a real-email account with an unconfirmed email
 * back to the login page before any data call.
 */
export function verifiedToken({ storage = globalThis.sessionStorage, navigate = (u) => globalThis.location.replace(u), now = Date.now } = {}) {
 const token = storage?.getItem(TOKEN_KEY) || '';
 if (!token) return '';
 const claims = decodeClaims(token);
 if (claims?.exp && claims.exp * 1000 <= now()) { clearSession(storage); return ''; }
 if (needsEmailConfirmation(claims)) {
  navigate('login.html?verify=1');
  return '';
 }
 return token;
}
