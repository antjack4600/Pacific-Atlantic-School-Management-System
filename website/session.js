// Shared website session helpers (HttpOnly cookie session).
//
// Signing in exchanges the Firebase ID token once at POST /v1/session; the
// server then sets an HttpOnly, SameSite=Strict cookie and JavaScript never
// holds the token again. Pages only know the display name.

const NAME_KEY = 'pasms_username';

export function signedIn(storage = globalThis.sessionStorage) {
 return Boolean(storage?.getItem(NAME_KEY));
}

export function sessionName(storage = globalThis.sessionStorage) {
 return storage?.getItem(NAME_KEY) || '';
}

export function rememberName(name, storage = globalThis.sessionStorage) {
 try { storage?.setItem(NAME_KEY, String(name || '')); } catch { /* storage may be blocked */ }
}

/** fetch() against the PASMS API with the session cookie attached. */
export async function apiFetch(url, options = {}) {
 const res = await fetch(url, { credentials: 'include', ...options, headers: { ...(options.headers || {}) } });
 return res;
}

/** Create the cookie session from an ID token (only used by the login page). */
export async function openSession(idToken, apiBase) {
 const res = await fetch(`${String(apiBase || '').replace(/\/+$/, '')}/v1/session`, {
  method: 'POST',
  credentials: 'include',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
  body: '{}',
 });
 const body = await res.json().catch(() => ({}));
 return { ok: res.ok, status: res.status, error: body.error || '', username: body.username || '' };
}

/** Delete the cookie session and the local display name. */
export async function signOut(apiBase, storage = globalThis.sessionStorage) {
 try { await fetch(`${String(apiBase || '').replace(/\/+$/, '')}/v1/session`, { method: 'DELETE', credentials: 'include' }) } catch { /* offline */ }
 storage?.removeItem(NAME_KEY);
}
