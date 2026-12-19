// Worksheet IPC contract (ported from skorz-scan-a1, adapted to the current app):
// the handlers live in app/electron/analytics-integrations.mjs (registered by main.mjs),
// the preload exposes them, and the renderer CSP stays locked to local content.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('worksheet IPC is registered and imported by main', () => {
  const main = read('../app/electron/main.mjs');
  const integrations = read('../app/electron/analytics-integrations.mjs');
  assert.match(main, /registerAnalyticsIntegrations\(ipcMain/);
  for (const ch of ['sms:importWorksheets', 'sms:getWorksheets', 'sms:getQuestionResults', 'sms:recordQuestionResults']) {
    assert.match(integrations, new RegExp(ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), ch);
  }
});

test('permission requests stay denied (the scan tab reads files, not the camera)', () => {
  const main = read('../app/electron/main.mjs');
  const renderer = read('../app/electron/renderer.js');
  assert.match(main, /setPermissionRequestHandler\(\(_wc, _perm, cb\) => cb\(false\)\)/);
  assert.doesNotMatch(renderer, /getUserMedia|mediaDevices/);
});

test('preload exposes worksheet channels', () => {
  const pre = read('../app/electron/preload.cjs');
  for (const ch of ['importWorksheets', 'getWorksheets', 'getQuestionResults', 'recordQuestionResults']) assert.match(pre, new RegExp(ch));
});

test('renderer CSP keeps connect-src none and no remote sources', () => {
  const html = read('../app/electron/renderer.html');
  assert.match(html, /connect-src\s+'none'/);
  assert.match(html, /default-src\s+'self'/);
  assert.doesNotMatch(html, /(?:src|href)\s*=\s*["']https?:/, 'no remote resource loads');
});
