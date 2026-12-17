// Trusted backend config: URL validation, atomic 0600 write, no secrets persisted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeTrustedConfig, readTrustedConfig, writeTrustedConfig } from '../app/trusted-config.mjs';

test('normalize validates URLs and strips trailing slashes', () => {
  assert.deepEqual(
    normalizeTrustedConfig({ serverUrl: 'https://api.x.com/', loginUrl: 'https://x.com/login.html/' }),
    { serverUrl: 'https://api.x.com', loginUrl: 'https://x.com/login.html' });
  assert.deepEqual(normalizeTrustedConfig({}), { serverUrl: '', loginUrl: '' });
  assert.deepEqual(normalizeTrustedConfig(null), { serverUrl: '', loginUrl: '' });
  assert.throws(() => normalizeTrustedConfig({ serverUrl: 'ftp://x' }), /http\(s\)/);
  assert.throws(() => normalizeTrustedConfig({ serverUrl: 'nope' }), /absolute URL/);
});

test('write stores only the URLs with mode 600; read tolerates missing/corrupt files', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pasms-trusted-'));
  const file = path.join(dir, 'trusted-backend.json');
  assert.deepEqual(readTrustedConfig(file), { serverUrl: '', loginUrl: '' });
  writeTrustedConfig(file, {
    serverUrl: 'http://127.0.0.1:8787',
    loginUrl: 'http://127.0.0.1:8123/login.html',
    idToken: 'must-not-be-written',
    password: 'must-not-be-written',
  });
  const stored = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(stored, { serverUrl: 'http://127.0.0.1:8787', loginUrl: 'http://127.0.0.1:8123/login.html' });
  assert.equal(statSync(file).mode & 0o777, 0o600);
  writeFileSync(file, '{broken');
  assert.deepEqual(readTrustedConfig(file), { serverUrl: '', loginUrl: '' });
});
