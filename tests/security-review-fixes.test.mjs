// Fixes from the 2026-12-18 security review (M-1, M-2, L-1, L-4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiFetch, openSession, sessionName, signOut, signedIn } from '../website/session.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

test('M-1: production enrollment server refuses wildcard CORS and requires the secret', () => {
  const src = read('app/enrollment-server.mjs');
  assert.match(src, /isProd \? '' : '\*'/);
  assert.match(src, /PASMS_ENROLLMENT_SECRET is required in production/);
  assert.match(src, /PASMS_ENROLL_CORS must be one exact website origin in production/);
});

test('M-2: cookie session helpers expose no token storage', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  assert.equal(signedIn(storage), false);
  storage.setItem('pasms_username', 'u');
  assert.equal(signedIn(storage), true);
  assert.equal(sessionName(storage), 'u');
  for (const fn of [apiFetch, openSession, signOut]) assert.equal(typeof fn, 'function');
});

test('M-2: every data page uses the cookie-session guard and holds no token', () => {
  for (const page of ['school.js', 'profile.js', 'settings.js', 'onboarding.js', 'portal.js']) {
    const src = read(`website/${page}`);
    assert.ok(src.includes("import { signedIn, signOut } from './session.js'"), page);
    assert.ok(src.includes('const isSignedIn = signedIn()'), page);
    assert.ok(!src.includes("sessionStorage.getItem('pasms_id_token')"), `${page} must not read a token`);
    assert.ok(!src.includes('Bearer ${token}'), `${page} must not send a Bearer token`);
  }
  // the server enforces email confirmation (tested in tests/enrollment-http.test.mjs)
  assert.match(read('app/enrollment-http.mjs'), /email_unverified/);
});

test('L-1: record ids use the CSPRNG helper, not Math.random', () => {
  for (const file of ['app/finance.mjs', 'app/payroll.mjs', 'app/messaging.mjs', 'app/finance-audit.mjs', 'app/electron/main.mjs']) {
    const src = read(file);
    assert.ok(!src.includes('Math.random'), `${file} still uses Math.random`);
  }
  const helper = read('app/random-id.mjs');
  assert.match(helper, /crypto\.getRandomValues/);
});

test('L-4: privacy and terms pages exist and every website page links them', () => {
  for (const page of ['privacy.html', 'terms.html']) assert.ok(read(`website/${page}`).includes('<h1>'), page);
  for (const file of readdirSync(path.join(root, 'website')).filter((f) => f.endsWith('.html'))) {
    const src = read(`website/${file}`);
    assert.ok(src.includes('privacy.html') && src.includes('terms.html'), `${file} links privacy/terms`);
  }
});
