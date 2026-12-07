import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

test('top-right color button toggles persisted light/dark colors accessibly', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const css = read('app/electron/style.css');

  assert.match(html, /<button[^>]+type=["']button["'][^>]+id=["']colorToggle["'][^>]+class=["'][^"']*color-btn[^"']*["'][^>]+aria-pressed=["']false["']/, 'native color button exposes state');
  assert.match(html, /id=["']colorToggle["'][^>]*aria-label=["'][^"']+["']/, 'color button has accessible name');
  assert.match(html, /class=["'][^"']*appbar[^"']*["'][\s\S]*id=["']colorToggle["']/, 'color button is in appbar');
  assert.ok(!html.includes('id="languageToggle"'), 'language button is not added in this slice');

  assert.ok(js.includes("const COLOR_SCHEME_KEY = 'pasms-color-scheme'"), 'color preference key');
  assert.ok(js.includes("document.documentElement.dataset.colorScheme"), 'root color scheme state');
  assert.ok(js.includes("window.matchMedia('(prefers-color-scheme: dark)')"), 'system scheme default');
  assert.ok(js.includes("localStorage.getItem(COLOR_SCHEME_KEY)"), 'restores preference across reloads');
  assert.ok(js.includes("localStorage.setItem(COLOR_SCHEME_KEY"), 'persists preference');
  assert.ok(js.includes("colorToggle.setAttribute('aria-pressed'"), 'ARIA state stays synchronized');
  assert.ok(js.includes("colorToggle.setAttribute('aria-label'"), 'accessible label stays synchronized');
  assert.ok(js.includes("colorScheme === 'dark' ? 'light' : 'dark'") || js.includes("colorScheme = colorScheme === 'dark' ? 'light' : 'dark'"), 'click toggles light/dark');
  assert.ok(js.includes("colorToggle.addEventListener('click'"), 'click handler attached');

  assert.match(css, /\.color-btn\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/s, 'color button width/height');
  assert.ok(css.includes('margin-left') || css.includes('margin-inline-start'), 'appbar attendance does not collide');
  assert.ok(css.includes('position: fixed') === false || css.includes('.appbar'), 'appbar placement retained');
  assert.match(css, /\.appbar[\s\S]*margin-left:\s*auto[\s\S]*\.color-btn|\.attendance-mode[\s\S]*margin-left:\s*auto/, 'top-right alignment');
  assert.ok(css.includes(':focus-visible'), 'focus visible');
  assert.ok(css.includes('forced-colors'), 'forced colors support');
  assert.ok(css.includes('prefers-color-scheme'), 'system scheme fallback');
  assert.ok(css.includes('[data-color-scheme="dark"]'), 'dark scheme applies');
  assert.ok(css.includes('[data-color-scheme="light"]'), 'explicit light scheme overrides system dark');
});
