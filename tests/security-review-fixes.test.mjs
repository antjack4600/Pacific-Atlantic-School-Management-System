// Fixes from the 2026-12-18 security review (M-1, M-2, L-1, L-4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeClaims, needsEmailConfirmation, verifiedToken } from '../website/session.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const jwt = (claims) => `${b64url({ alg: 'none' })}.${b64url(claims)}.sig`;

function fakeStorage(token) {
  const data = new Map(token ? [['pasms_id_token', token], ['pasms_username', 'u']] : []);
  return { getItem: (k) => data.get(k) ?? null, removeItem: (k) => data.delete(k), remaining: () => [...data.keys()] };
}

test('M-1: production enrollment server refuses wildcard CORS and requires the secret', () => {
  const src = read('app/enrollment-server.mjs');
  assert.match(src, /isProd \? '' : '\*'/);
  assert.match(src, /PASMS_ENROLLMENT_SECRET is required in production/);
  assert.match(src, /PASMS_ENROLL_CORS must be one exact website origin in production/);
});

test('M-2: session guard clears expired tokens', () => {
  const storage = fakeStorage(jwt({ email: 'a@b.co', exp: 1 }));
  const token = verifiedToken({ storage, now: () => 10_000 });
  assert.equal(token, '');
  assert.deepEqual(storage.remaining(), []);
});

test('M-2: unverified real email is redirected to login; synthetic and verified emails pass', () => {
  const nav = [];
  const unverified = jwt({ email: 'principal@school.edu', email_verified: false, exp: 9_999_999_999 });
  assert.equal(verifiedToken({ storage: fakeStorage(unverified), navigate: (u) => nav.push(u) }), '');
  assert.deepEqual(nav, ['login.html?verify=1']);

  const verified = jwt({ email: 'principal@school.edu', email_verified: true, exp: 9_999_999_999 });
  assert.equal(verifiedToken({ storage: fakeStorage(verified), navigate: (u) => nav.push(u) }), verified);

  const synthetic = jwt({ email: 'teacher1@schools.pasms.local', email_verified: false, exp: 9_999_999_999 });
  assert.equal(verifiedToken({ storage: fakeStorage(synthetic), navigate: (u) => nav.push(u) }), synthetic);
  assert.equal(nav.length, 1, 'only the real unverified email redirects');
});

test('M-2: every data page uses the shared session guard', () => {
  for (const page of ['school.js', 'profile.js', 'settings.js', 'onboarding.js', 'portal.js']) {
    const src = read(`website/${page}`);
    assert.ok(src.includes("import { verifiedToken } from './session.js'"), page);
    assert.ok(src.includes('const token = verifiedToken()'), page);
    assert.ok(!src.includes("sessionStorage.getItem('pasms_id_token')"), `${page} must not read the raw token`);
  }
  assert.equal(needsEmailConfirmation(decodeClaims(jwt({ email: 'x@y.z', email_verified: false }))), true);
  assert.equal(needsEmailConfirmation(decodeClaims(jwt({ email: 'x@schools.pasms.local', email_verified: false }))), false);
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
