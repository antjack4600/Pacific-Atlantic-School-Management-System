// Signed, HttpOnly session cookie for the PASMS website (same-site deployment).
//
// The browser never stores the Firebase ID token in JavaScript: the login page
// exchanges it once at POST /v1/session, and the server sets
//   pasms_session=<payload>.<hmac>; HttpOnly; SameSite=Strict; Path=/
// The payload holds only the uid and the expiry; the HMAC makes it tamper-proof.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'pasms_session';

const b64url = (buf) => Buffer.from(buf).toString('base64url');

function hmac(secret, data) {
  return b64url(createHmac('sha256', String(secret)).update(data).digest());
}

/** Sign a session value: base64url(JSON{uid,exp}) + '.' + hmac. */
export function signSession(uid, { secret, ttlSeconds = 3600, now = () => Date.now() } = {}) {
  const id = String(uid || '').trim();
  if (!id) throw new Error('invalid-argument: uid required');
  if (!secret || String(secret).length < 16) throw new Error('invalid-argument: session secret required (16+ chars)');
  const exp = Math.floor(now() / 1000) + Math.max(1, Number(ttlSeconds) || 3600);
  const payload = b64url(JSON.stringify({ uid: id, exp }));
  return `${payload}.${hmac(secret, payload)}`;
}

/** Verify a session value -> uid, or null (bad format, bad hmac, expired). */
export function verifySession(value, { secret, now = () => Date.now() } = {}) {
  const raw = String(value || '');
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!secret) return null;
  const expected = hmac(secret, payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return null; }
  if (!data || typeof data.uid !== 'string' || !data.uid) return null;
  if (!Number.isFinite(data.exp) || data.exp * 1000 <= now()) return null;
  return data.uid;
}

/** Parse a Cookie header into a plain object (last value wins). */
export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

/** Set-Cookie value for a session. `secure` must be true on https deployments. */
export function sessionSetCookie(value, { maxAge = 3600, secure = true } = {}) {
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.max(1, Number(maxAge) || 3600)}${secure ? '; Secure' : ''}`;
}

/** Set-Cookie value that clears the session. */
export function sessionClearCookie({ secure = true } = {}) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}
