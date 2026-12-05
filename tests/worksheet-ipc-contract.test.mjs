import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('main registers worksheet IPC and narrow media permission', () => {
  const main = fs.readFileSync(new URL('../app/electron/main.mjs', import.meta.url), 'utf8');
  assert.match(main, /sms:importWorksheets/);
  assert.match(main, /sms:getWorksheets/);
  assert.match(main, /sms:getQuestionResults/);
  assert.match(main, /sms:recordQuestionResults/);
  assert.match(main, /permission\s*===\s*'media'/);
  assert.doesNotMatch(main, /setPermissionRequestHandler\(\(_wc, _perm, cb\) => cb\(false\)\)/);
});

test('preload exposes worksheet channels', () => {
  const pre = fs.readFileSync(new URL('../app/electron/preload.cjs', import.meta.url), 'utf8');
  for (const ch of ['importWorksheets','getWorksheets','getQuestionResults','recordQuestionResults']) assert.match(pre, new RegExp(ch));
});

test('renderer CSP allows local blob media/img but keeps connect-src none', () => {
  const html = fs.readFileSync(new URL('../app/electron/renderer.html', import.meta.url), 'utf8');
  assert.match(html, /media-src\s+'self'\s+blob:/);
  assert.match(html, /img-src\s+'self'\s+data:\s+blob:/);
  assert.match(html, /connect-src\s+'none'/);
});
