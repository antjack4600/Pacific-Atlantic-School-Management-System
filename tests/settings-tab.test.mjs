import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

test('import safety options move from homepage to a Settings tab without breaking hooks', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const mainOpen = html.indexOf('<main');
  const dashboard = html.match(/<section[^>]+id=["']dashboard["'][\s\S]*?<\/section>/i)?.[0] ?? '';
  const settings = html.match(/<section[^>]+id=["']settings["'][\s\S]*?<\/section>/i)?.[0] ?? '';
  const beforeMain = html.slice(0, mainOpen);

  assert.match(html, /<button[^>]+type=["']button["'][^>]+class=["'][^"']*\btab\b[^"']*["'][^>]+data-tab=["']settings["'][^>]*>\s*Settings\s*<\/button>/i, 'Settings nav button');
  assert.ok(settings, 'Settings section exists');
  assert.match(settings, /id=["']settings-h["']/i, 'Settings heading id');
  assert.match(settings, /<h2[^>]*id=["']settings-h["'][^>]*>\s*Settings\s*<\/h2>/i, 'Settings heading');
  assert.match(settings, /<input[^>]+type=["']checkbox["'][^>]+id=["']ioDryRun["']/i, 'Dry-run checkbox in Settings');
  assert.match(settings, /id=["']ioDryRun["'][^>]*>\s*Dry-run \(no writes\)/i, 'Dry-run copy in Settings');
  assert.match(settings, /<select[^>]+id=["']ioMode["']/i, 'On error select in Settings');
  assert.match(settings, /value=["']reject-on-error["'][^>]*>reject-on-error \(no partial\)<\/option>/i, 'reject-on-error option');
  assert.match(settings, /value=["']partial["'][^>]*>partial \(explicit\)<\/option>/i, 'partial option');
  assert.match(settings, /backup before write[\s\S]*no overwrite[\s\S]*no secrets/i, 'safety notice in Settings');
  assert.doesNotMatch(beforeMain, /id=["']ioDryRun["']|id=["']ioMode["']|backup before write/i, 'not rendered globally before main');
  assert.doesNotMatch(dashboard, /id=["']ioDryRun["']|id=["']ioMode["']|backup before write/i, 'not on dashboard');
  assert.equal((html.match(/id=["']ioDryRun["']/g) || []).length, 1, 'single Dry-run control');
  assert.equal((html.match(/id=["']ioMode["']/g) || []).length, 1, 'single On error control');

  assert.ok(js.includes("document.querySelector('#ioDryRun')?.checked"), 'Dry-run still read by imports');
  assert.ok(js.includes("document.querySelector('#ioMode')?.value==='partial'?'partial':'reject-on-error'"), 'On error still read by imports');
});
