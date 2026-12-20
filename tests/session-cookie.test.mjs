// HttpOnly cookie sessions: signing, tampering, expiry, parsing and attributes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCookies, SESSION_COOKIE, sessionClearCookie, sessionSetCookie, signSession, verifySession } from '../app/session-cookie.mjs';

const SECRET = 'test-secret-0123456789abcdef';

test('sign/verify round trip returns the uid', () => {
  const value = signSession('u1', { secret: SECRET });
  assert.equal(verifySession(value, { secret: SECRET }), 'u1');
});

test('a tampered or foreign-signed value is rejected', () => {
  const value = signSession('u1', { secret: SECRET });
  const [payload, sig] = value.split('.');
  assert.equal(verifySession(`${payload}.${sig.slice(0, -1)}x`, { secret: SECRET }), null);
  assert.equal(verifySession(signSession('u1', { secret: 'another-secret-0123456789' }), { secret: SECRET }), null);
  assert.equal(verifySession('garbage', { secret: SECRET }), null);
  assert.equal(verifySession(value, {}), null, 'no secret, no session');
});

test('expired sessions are rejected', () => {
  const value = signSession('u1', { secret: SECRET, ttlSeconds: 60, now: () => 1_000_000 });
  assert.equal(verifySession(value, { secret: SECRET, now: () => 1_030_000 }), 'u1');
  assert.equal(verifySession(value, { secret: SECRET, now: () => 1_100_000 }), null);
});

test('signSession validates its input', () => {
  assert.throws(() => signSession('', { secret: SECRET }), /uid required/);
  assert.throws(() => signSession('u1', { secret: 'short' }), /session secret/);
});

test('cookie parsing and attributes', () => {
  assert.deepEqual(parseCookies('a=1; pasms_session=xyz; b=2'), { a: '1', pasms_session: 'xyz', b: '2' });
  assert.deepEqual(parseCookies(''), {});
  const set = sessionSetCookie('v', { maxAge: 3600, secure: true });
  assert.match(set, new RegExp(`^${SESSION_COOKIE}=v; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600; Secure$`));
  assert.match(sessionSetCookie('v', { secure: false }), /HttpOnly; SameSite=Strict; Max-Age=3600$/);
  assert.match(sessionClearCookie(), /Max-Age=0/);
});
