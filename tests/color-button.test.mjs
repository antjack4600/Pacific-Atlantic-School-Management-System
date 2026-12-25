import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const langs = ['en', 'my', 'zh', 'vi', 'th', 'km', 'id', 'ja', 'lo'];
const themes = ['blue', 'purple', 'navy', 'green', 'orange', 'pink', 'teal', 'red'];

test('direct-action color and language rows + mode button match layout spec', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const i18n = read('app/electron/i18n.mjs');
  const css = read('app/electron/style.css');
  const appbar = html.slice(html.indexOf('<header class="appbar"'), html.indexOf('</header>'));
  const controls = html.slice(html.indexOf('<div class="lang-color-btns"'), html.indexOf('<nav class="tabs"'));

  assert.ok(controls, 'controls rendered at app root outside scrolling page panels');
  assert.ok(!appbar.includes('lang-btn') && !appbar.includes('color-btn'), 'controls not inside appbar scrolling/layout block');
  assert.ok(html.includes('<script type="module" src="renderer.js"></script>'), 'renderer module loads shared i18n');

  // Fixed container: two direct rows on the left, mode button to their right
  for (const snippet of [
    '.lang-color-btns {', '--controls-width: 400px', 'position: fixed', 'top: 12px', 'right: 12px',
    'display: flex', 'flex-direction: row', 'align-items: stretch', 'gap: 8px', 'z-index: 1000',
    '@media (max-width: 700px)', 'top: 8px', 'right: 8px', 'gap: 6px',
  ]) assert.ok(css.includes(snippet), `container CSS ${snippet}`);
  assert.ok(controls.includes('class="controls-rows"'), 'left column holds both rows');
  assert.ok(css.includes('.controls-rows { display: flex; flex-direction: column; gap: 8px; }'), 'rows stacked vertically');
  const colorRowPos = controls.indexOf('id="colorButtonRow"');
  const langRowPos = controls.indexOf('id="langButtonRow"');
  const modePos = controls.indexOf('id="modeToggle"');
  assert.ok(colorRowPos > -1 && langRowPos > colorRowPos && modePos > langRowPos, 'color row above language row, mode button after both');

  // Both rows share the exact same horizontal length; colors on top, languages below
  for (const snippet of [
    '.color-btn-row, .lang-btn-row {', 'width: var(--controls-width)', 'height: 44px', 'display: grid', 'gap: 4px', 'padding: 4px',
    '.color-btn-row { grid-template-columns: repeat(8, minmax(0, 1fr)); }',
    '.lang-btn-row { grid-template-columns: repeat(9, minmax(0, 1fr)); }',
    '.color-btn-row .swatch, .lang-btn-row .lang-option {', 'width: 100%', 'height: 100%',
    '.mode-toggle { width: 44px', 'align-self: stretch',
  ]) assert.ok(css.includes(snippet), `row/toggle CSS ${snippet}`);

  // No drop menus or popovers associated with the buttons
  for (const forbidden of ['color-popover', 'lang-popover', 'popoverTitle', 'aria-expanded', 'hidden']) {
    assert.ok(!controls.includes(forbidden), `no dropdown markup: ${forbidden}`);
  }
  for (const forbidden of ['showColors', 'showLangs', 'langPopover', 'colorPopover', 'syncPopovers']) {
    assert.ok(!js.includes(forbidden), `no popover logic: ${forbidden}`);
  }

  // All 8 themes + all 9 languages rendered as direct buttons with real full-app i18n
  assert.ok(js.includes("const THEMES = [") && js.includes('renderColorRow()') && js.includes('renderLangList()'));
  for (const id of themes) assert.ok(js.includes(`{ id: '${id}'`), `${id} theme`);
  for (const id of langs) assert.ok(i18n.includes(`id: '${id}'`), `${id} language`);
  assert.ok(i18n.includes("label: 'မြန်မာ'") && i18n.includes('label: \'中文\'') && i18n.includes('label: \'Tiếng Việt\'') && i18n.includes('label: \'ไทย\'') && i18n.includes('label: \'ខ្មែរ\'') && i18n.includes('label: \'Indonesia\'') && i18n.includes('label: \'日本語\'') && i18n.includes('label: \'ລາວ\''));
  assert.ok(i18n.includes("STORE_KEY = 'pasms-lang'") && i18n.includes("document.documentElement.lang"));
  assert.ok(!js.includes('location.reload') && !i18n.includes('location.reload'), 'no full page reload');

  // CSP-safe stylesheet swatch colors, circular icons, mode toggle states
  for (const snippet of [
    '.color-btn-row .swatch::before {', 'width: 22px', 'height: 22px', 'aspect-ratio: 1', 'border-radius: 999px', 'background: var(--swatch-color)',
    '.color-btn-row .swatch:hover::before', '.color-btn-row .swatch[aria-pressed="true"]::before',
    '.swatch[data-theme-set="blue"] { --swatch-color: #1273BF; }',
    '.mode-toggle:hover', '.mode-toggle[aria-pressed="true"]',
  ]) assert.ok(css.includes(snippet), `swatch/toggle CSS ${snippet}`);
  assert.ok(!html.includes('style="--swatch-color'), 'CSP-safe no inline styles');
  assert.ok(js.includes("THEME_KEY = 'pasms-theme'") && js.includes("MODE_KEY = 'pasms-mode'"));
  assert.ok(js.includes("DEFAULT_THEME = 'blue'") && js.includes("DEFAULT_MODE = 'light'"));
  assert.ok(js.includes("root.setAttribute('data-theme'") && js.includes("root.setAttribute('data-mode'"));
  assert.ok(js.includes("currentMode === 'dark' ? 'light' : 'dark'"));
  assert.ok(js.includes('setLang(langBtn.dataset.langSet)') && js.includes('applyColorTheme(swatch.dataset.themeSet, currentMode)'));
  assert.ok(js.includes('writePref(THEME_KEY, currentTheme); writePref(MODE_KEY, currentMode);'));
  assert.ok(js.includes('readPref(THEME_KEY, DEFAULT_THEME') && js.includes('readPref(MODE_KEY, DEFAULT_MODE'));
  assert.ok(js.includes('renderColorFace();') && js.includes('renderLanguageFace();'));

  // Accessibility
  assert.ok(css.includes(':focus-visible'), 'focus visible');
  assert.ok(css.includes('forced-colors'), 'forced colors');
  assert.ok(css.includes('prefers-reduced-motion'), 'reduced motion');
});
