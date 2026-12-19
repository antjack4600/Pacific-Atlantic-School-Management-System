import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const langs = ['en', 'my', 'zh', 'vi', 'th', 'km', 'id', 'ja', 'lo'];
const themes = ['blue', 'purple', 'navy', 'green', 'orange', 'pink', 'teal', 'red'];

test('language + color shared buttons match owner signature spec exactly', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const i18n = read('app/electron/i18n.mjs');
  const css = read('app/electron/style.css');
  const appbar = html.slice(html.indexOf('<header class="appbar"'), html.indexOf('</header>'));
  const controls = html.slice(html.indexOf('<div class="lang-color-btns">'), html.indexOf('<nav class="tabs"'));

  assert.ok(controls, 'controls rendered at app root outside scrolling page panels');
  assert.ok(!appbar.includes('lang-btn'), 'controls not inside appbar scrolling/layout block');
  assert.ok(html.includes('<script type="module" src="renderer.js"></script>'), 'renderer module loads shared i18n');

  // Container + placement + matched pair
  for (const snippet of [
    '.lang-color-btns {', 'position: fixed', 'top: 12px', 'right: 12px', 'display: flex', 'gap: 8px', 'z-index: 1000', 'align-items: flex-start',
    '@media (max-width: 700px)', 'top: 8px', 'right: 8px', 'gap: 6px',
  ]) assert.ok(css.includes(snippet), `container CSS ${snippet}`);
  const languagePos = controls.indexOf('class="lang-btn"');
  const colorPos = controls.indexOf('class="color-btn"');
  assert.ok(languagePos > -1 && colorPos > languagePos, 'Language Button first; Color Button second');
  assert.ok(controls.includes('class="color-btn-wrap"') && controls.includes('class="lang-btn"') && controls.includes('class="color-btn"'), 'matched buttons');

  // Exact shell + icons
  for (const snippet of [
    '.lang-btn, .color-btn {', 'width: 44px', 'height: 44px', 'border: 1px solid var(--border)',
    'color-mix(in srgb, var(--card, var(--surface)) 92%, transparent)', 'backdrop-filter: blur(8px)', 'color: var(--text, var(--ink))',
    'border-radius: 12px', 'box-shadow: 0 6px 20px rgba(16,31,85,0.10)', 'padding: 0', 'cursor: pointer', 'flex-direction: column',
    'gap: 1px', 'transition: transform .12s ease, box-shadow .12s ease, border-color .12s ease',
    '.lang-btn:hover, .color-btn:hover { transform: translateY(-1px); border-color: var(--brand, var(--navy)); box-shadow: 0 8px 24px rgba(16,31,85,0.14); }',
    '.lang-btn:active, .color-btn:active { transform: translateY(0); }', 'width: 40px', 'height: 40px',
    '.lang-btn-flag { font-size: 18px; line-height: 1; }', '.lang-btn-code { font-size: 9px; font-weight: 800; letter-spacing: .04em; color: var(--muted); line-height: 1; }',
  ]) assert.ok(css.includes(snippet), `button CSS ${snippet}`);
  assert.ok(controls.includes('<span class="lang-btn-flag" aria-hidden="true">🇺🇸</span>'));
  assert.ok(controls.includes('<span class="lang-btn-code">EN</span>'));
  assert.ok(controls.includes('aria-label="Change language"') && controls.includes('aria-expanded="false"') && controls.includes('title="Language"'));
  assert.ok(controls.includes('<span class="color-btn-icon" aria-hidden="true">◐</span>'));
  assert.ok(controls.includes('aria-label="Change colors"') && controls.includes('title="Colors"'));
  assert.ok(css.includes('.color-btn-icon { font-size: 20px; line-height: 1; color: var(--brand, var(--navy)); }'));
  assert.ok(!html.includes('class="color-btn" style="') && !controls.includes('style="--swatch-color'), 'CSP-safe no inline styles');

  // Language popover + all 9 languages + real full-app keyed i18n
  for (const snippet of ['class="color-popover lang-popover"', 'class="color-popover-title"', 'class="lang-list"', 'hidden']) assert.ok(controls.includes(snippet), `language popover ${snippet}`);
  assert.ok(controls.includes('id="languagePopoverTitle"'));
  for (const id of langs) assert.ok(i18n.includes(`id: '${id}'`), `${id} language`);
  assert.ok(i18n.includes("label: 'မြန်မာ'") && i18n.includes('label: \'中文\'') && i18n.includes('label: \'Tiếng Việt\'') && i18n.includes('label: \'ไทย\'') && i18n.includes('label: \'ខ្មែរ\'') && i18n.includes('label: \'Indonesia\'') && i18n.includes('label: \'日本語\'') && i18n.includes('label: \'ລາວ\''));
  assert.ok(i18n.includes("STORE_KEY = 'pasms-lang'") && i18n.includes("document.documentElement.lang"));
  assert.ok(js.includes("langPopover.hidden = !showLangs") && js.includes("colorPopover.hidden = !showColors"));
  assert.ok(js.includes('showLangs = !showLangs; showColors = false') && js.includes('showColors = !showColors; showLangs = false'), 'only one popover');
  assert.ok(js.includes("document.addEventListener('mousedown'") && js.includes('.lang-color-btns'), 'outside click closes');
  assert.ok(js.includes("data-lang-set") && js.includes("setLang(langBtn.dataset.langSet)") && js.includes('showLangs = false'));
  assert.ok(i18n.includes('applyTranslations') && i18n.includes('originalText') && i18n.includes('originalAttrs'));
  assert.ok(!js.includes('location.reload') && !i18n.includes('location.reload'), 'no full page reload');

  // Color popover exact Class Glasses reference
  for (const snippet of [
    '.color-popover {', 'top: 52px', 'right: 0', 'color-mix(in srgb, var(--card, var(--surface)) 96%, transparent)', 'backdrop-filter: blur(10px)',
    'border-radius: 14px', 'padding: 10px 12px', 'box-shadow: 0 12px 30px rgba(16,31,85,0.14)', 'min-width: 220px', 'min-width: 200px',
    '.color-popover-title { font-size: 11px; font-weight: 800; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; margin-bottom: 8px; }',
    '.theme-swatches', 'flex-wrap: wrap', 'gap: 4px',
  ]) assert.ok(css.includes(snippet), `color popover CSS ${snippet}`);
  assert.ok(controls.includes('id="colorPopover"') && controls.includes('id="colorsPopoverTitle"'));
  for (const id of themes) assert.ok(controls.includes(`data-theme-set="${id}"`), `${id} swatch`);
  assert.ok(controls.includes('class="mode-toggle"'));
  assert.ok(js.includes("THEME_KEY = 'pasms-theme'") && js.includes("MODE_KEY = 'pasms-mode'"));
  assert.ok(js.includes("DEFAULT_THEME = 'blue'") && js.includes("DEFAULT_MODE = 'light'"));
  assert.ok(js.includes("root.setAttribute('data-theme'") && js.includes("root.setAttribute('data-mode'"));
  assert.ok(js.includes("currentMode === 'dark' ? 'light' : 'dark'"));
  assert.ok(css.includes('[data-theme="blue"]') && css.includes('--swatch-color: #1273BF'));
  for (const snippet of [
    '.swatch { width: 20px; height: 20px;', '.swatch::before { content: ""; position: absolute; inset: 3px; border-radius: 999px; background: var(--swatch-color);',
    '.swatch:hover::before { transform: scale(1.12);', '.swatch[aria-pressed="true"]::before { transform: scale(1.15);', '.swatch { width: 18px; height: 18px; }',
    '.mode-toggle { width: 22px; height: 22px;', '.mode-toggle[aria-pressed="true"]',
  ]) assert.ok(css.includes(snippet), `swatch CSS ${snippet}`);

  // Accessibility + performance + persistence
  assert.ok(css.includes(':focus-visible'), 'focus visible');
  assert.ok(css.includes('forced-colors'), 'forced colors');
  assert.ok(css.includes('prefers-reduced-motion'), 'reduced motion');
  assert.ok(js.includes('writePref(THEME_KEY, currentTheme); writePref(MODE_KEY, currentMode);'));
  assert.ok(js.includes('readPref(THEME_KEY, DEFAULT_THEME') && js.includes('readPref(MODE_KEY, DEFAULT_MODE'));
  assert.ok(js.includes('renderColorFace();') && js.includes('renderLanguageFace();'));
});
