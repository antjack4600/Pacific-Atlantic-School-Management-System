// Static checks for the Electron trusted-backend wiring (runtime is exercised by
// `SMOKE=1 electron .`; loopback flow tested in tests/loopback-auth.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const MAIN = read('app/electron/main.mjs');
const PRELOAD = read('app/electron/preload.cjs');
const HTML = read('app/electron/renderer.html');
const JS = read('app/electron/renderer.js');
const LOGIN = read('website/login.js');

test('main registers the trusted IPC handlers and keeps the session in memory', () => {
  for (const ch of ['sms:trustedConfigGet', 'sms:trustedConfigSet', 'sms:trustedSignIn', 'sms:trustedSignOut', 'sms:trustedParentPortal']) {
    assert.ok(MAIN.includes(ch), ch);
  }
  assert.match(MAIN, /const trustedSession = \{ idToken: null \}/);
  assert.match(MAIN, /never persisted/);
  assert.match(MAIN, /startLoopbackReceiver\(\)/);
  assert.match(MAIN, /shell\.openExternal/);
  // the token only ever comes from the loopback result, never from the renderer
  // every assignment to the session is either the loopback result or a sign-out
  const assigns = [...MAIN.matchAll(/trustedSession\.idToken\s*=\s*([^;]+);/g)].map((m) => m[1].trim());
  assert.deepEqual(assigns, ['idToken', 'null']);
  assert.ok(!/ipcMain\.handle\('sms:trustedSignIn'[\s\S]{0,400}_e\b/.test(MAIN), 'sign-in takes no renderer data');
});

test('grades/finance reads go through the trusted flows with local fallback', () => {
  assert.match(MAIN, /import \{ createTrustedFlows \} from '\.\/trusted-flows\.mjs'/);
  assert.match(MAIN, /trustedFlows\(\)\.getGrades\(filters \|\| \{\}\)/);
  assert.match(MAIN, /trustedFlows\(\)\.getFinance\(args \|\| \{\}\)/);
  assert.match(MAIN, /if \(!cfg\.serverUrl \|\| !trustedSession\.idToken\) return null/);
});

test('grade and finance writes go through the trusted client when signed in', () => {
  assert.match(MAIN, /function trustedClientOrNull\(\)/);
  assert.match(MAIN, /trusted\.submitGrade\(data\)/);
  assert.match(MAIN, /trusted\.createFinance\(data\)/);
});

test('preload exposes the trusted methods (no raw ipcRenderer)', () => {
  for (const m of ['trustedConfigGet', 'trustedConfigSet', 'trustedSignIn', 'trustedSignOut', 'trustedParentPortal']) {
    assert.ok(PRELOAD.includes(m), m);
  }
  assert.doesNotMatch(PRELOAD, /exposeInMainWorld\(['"]ipcRenderer/);
});

test('renderer offers the trusted settings + online portal button without password fields', () => {
  for (const id of ['trustedServerUrl', 'trustedLoginUrl', 'trustedSave', 'trustedSignIn', 'trustedSignOut', 'trustedStatus', 'onlinePortalBtn']) {
    assert.ok(HTML.includes(`id="${id}"`), id);
  }
  assert.match(JS, /refreshTrusted\(\)/);
  assert.doesNotMatch(HTML + JS, /type\s*=\s*["']password["']/i);
});

test('website login hands the token only to an exact 127.0.0.1 loopback origin', () => {
  assert.match(LOGIN, /http:\\\/\\\/127\\\.0\\\.0\\\.1:\\d\{1,5\}/);
  assert.match(LOGIN, /location\.replace\(`\$\{redirect\}callback#state=/);
});
