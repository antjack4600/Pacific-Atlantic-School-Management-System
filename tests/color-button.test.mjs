import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const themes = ['pink', 'yellow', 'red', 'navy', 'black', 'purple', 'lightblue', 'green'];

test('top-right color control is a row of color swatch buttons', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const css = read('app/electron/style.css');

  assert.match(html, /class=["'][^"']*appbar[^"']*["'][\s\S]*class=["'][^"']*theme-swatches[^"']*["']/, 'swatch row is in appbar');
  assert.match(html, /class=["'][^"']*theme-swatches[^"']*["'][^>]*role=["']group["'][^>]*aria-label=["']Choose a colour theme["']/, 'labeled swatch group');
  assert.ok(!html.includes('id="colorToggle"'), 'single light/dark button replaced');
  assert.ok(!html.includes('id="languageToggle"'), 'language button is not added in this slice');

  for (const theme of themes) {
    assert.ok(html.includes(`data-theme-set="${theme}"`), `${theme} swatch`);
    assert.ok(css.includes(`[data-theme="${theme}"]`), `${theme} palette`);
    assert.ok(css.includes(`[data-theme-set="${theme}"]`), `${theme} swatch color`);
  }
  assert.equal((html.match(/class=["'][^"']*\bswatch\b[^"']*["'][^>]*type=["']button["']|type=["']button["'][^>]*class=["'][^"']*\bswatch\b[^"']*["']/g) || []).length, themes.length, 'one native button per swatch');
  assert.ok(!html.includes('style="--swatch-color:'), 'CSP-safe stylesheet swatch display color');
  assert.ok(html.includes('aria-pressed="false"'), 'initial pressed states');
  assert.ok(html.includes('aria-label="Pink theme"'), 'accessible swatch names');

  assert.ok(js.includes("const COLOR_SCHEME_KEY = 'pasms-theme'"), 'PASMS theme preference key');
  assert.ok(js.includes("const themeButtons = document.querySelectorAll('[data-theme-set]')"), 'all swatch buttons wired');
  assert.ok(js.includes("document.documentElement.setAttribute('data-theme', theme)"), 'root theme applies');
  assert.ok(js.includes("document.documentElement.removeAttribute('data-theme')"), 'default theme removes attribute');
  assert.ok(js.includes("btn.setAttribute('aria-pressed'"), 'pressed states synchronized');
  assert.ok(js.includes("btn.dataset.themeSet === theme"), 'only selected swatch pressed');
  assert.ok(js.includes("localStorage.getItem(COLOR_SCHEME_KEY)"), 'saved preference restored');
  assert.ok(js.includes("localStorage.setItem(COLOR_SCHEME_KEY, theme)"), 'click persists selected theme');
  assert.ok(js.includes("btn.addEventListener('click'"), 'click handlers attached');
  assert.ok(!js.includes("colorScheme === 'dark' ? 'light' : 'dark'"), 'not a single light/dark toggle');

  assert.match(css, /\.theme-swatches\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*repeat\(4,\s*44px\)/s, 'shorter two-row swatch grid');
  assert.match(css, /\.swatch\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/s, 'swatch target size');
  assert.match(css, /\.swatch::before\s*\{[^}]*width:\s*24px[^}]*height:\s*24px/s, 'clearly visible color circles');
 assert.match(css, /\.swatch::before\s*\{[^}]*background:\s*var\(--swatch-color\)/s, 'different color per button');
  assert.ok(css.includes('margin-left') || css.includes('margin-inline-start'), 'appbar spacing');
  assert.ok(css.includes(':focus-visible'), 'focus visible');
  assert.ok(css.includes('forced-colors'), 'forced colors support');
  assert.ok(css.includes('prefers-reduced-motion'), 'reduced motion preference');
  assert.ok(css.includes('prefers-color-scheme'), 'system scheme fallback');
});
