import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const langs = ['en', 'my', 'zh', 'vi', 'th', 'km', 'id', 'ja', 'lo'];
const themes = ['blue', 'purple', 'navy', 'green', 'orange', 'pink', 'teal', 'red'];

test('unified fixed top-right dock: aligned equal color/language rows, labelled mode + log out buttons', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const i18n = read('app/electron/i18n.mjs');
  const css = read('app/electron/style.css');
  const appbar = html.slice(html.indexOf('<header class="appbar"'), html.indexOf('</header>'));
  const controls = html.slice(html.indexOf('<div class="lang-color-btns"'), html.indexOf('<nav class="tabs"'));

  assert.ok(controls, 'controls rendered at app root outside scrolling page panels');
  assert.ok(!appbar.includes('lang-btn') && !appbar.includes('color-btn'), 'controls not inside appbar scrolling/layout block');
  assert.ok(html.includes('<script type="module" src="renderer.js"></script>'), 'renderer module loads shared i18n');

  // One unified dock, fixed top-right, never moves while scrolling
  for (const snippet of [
    ':root {', '--controls-width: 288px', '--dock-cell: 28px', '--dock-action-width: 118px',
    '.lang-color-btns {', 'position: fixed', 'top: 4px', 'right: 10px', 'z-index: 1000',
    '.controls-dock {', 'display: flex', 'align-items: stretch', 'padding: 6px 8px', 'border-radius: 12px',
    'background: rgba(20, 30, 48, 0.96)', 'backdrop-filter: blur(10px)', 'color-scheme: dark',
    '@media (max-width: 700px)', 'top: 4px', 'right: 6px',
  ]) assert.ok(css.includes(snippet), `unified dock CSS ${snippet}`);
  assert.ok(controls.includes('class="controls-dock"'), 'single shared background container');
  assert.ok(controls.includes('class="controls-rows"'), 'left column holds both rows');
  assert.ok(css.includes('.controls-rows { display: flex; flex-direction: column; gap: 4px; width: var(--controls-width); }'), 'rows stacked vertically at equal length');
  assert.ok(css.includes('position: sticky; top: 0; z-index: 100;'), 'appbar sticky so scrolling content never runs under controls');
  assert.ok(css.includes('padding-right: calc(var(--controls-width) + 168px)'), 'appbar reserves space for top-right controls');
  assert.ok(css.includes('position: sticky; top: 78px; z-index: 15;'), 'sticky tabs sit below the control dock');
  const colorRowPos = controls.indexOf('id="colorButtonRow"');
  const langRowPos = controls.indexOf('id="langButtonRow"');
  const modePos = controls.indexOf('id="modeToggle"');
  const logoutPos = controls.indexOf('id="logoutBtn"');
  assert.ok(colorRowPos > -1 && langRowPos > colorRowPos && modePos > langRowPos && logoutPos > modePos,
    'color row above language row, mode and log out buttons to the right');

  // Equal row length, identical uniform tile size/proportion for colors and languages, no per-row boxes
  for (const snippet of [
    '.color-btn-row, .lang-btn-row { width: 100%; height: var(--dock-cell); display: flex; align-items: center; gap: 0; margin: 0; padding: 0; }',
    '.color-btn-row { justify-content: space-between; }',
    '.lang-btn-row { justify-content: space-between; }',
    '.color-btn-row .swatch, .lang-btn-row .lang-option {',
    'width: var(--dock-cell); min-width: var(--dock-cell); height: var(--dock-cell); min-height: var(--dock-cell); flex: 0 0 var(--dock-cell); padding: 0;',
    'border-radius: 7px;',
    '.dock-actions {', 'width: var(--dock-action-width)', 'padding-left: 10px', 'border-left: 1px solid #42556f',
    'width: 100%; min-width: 0; height: var(--dock-cell); min-height: var(--dock-cell);', 'font: 700 12px/1 var(--font)',
  ]) assert.ok(css.includes(snippet), `aligned tile/action CSS ${snippet}`);
  assert.ok(!/\.(color-btn-row|lang-btn-row)\s*\{[^}]*(background|border|box-shadow)/.test(css), 'rows share one dock background, no separate row boxes');

  // No drop menus or popovers associated with the buttons
  for (const forbidden of ['color-popover', 'lang-popover', 'popoverTitle', 'aria-expanded']) {
    assert.ok(!controls.includes(forbidden), `no dropdown markup: ${forbidden}`);
  }
  for (const forbidden of ['showColors', 'showLangs', 'langPopover', 'colorPopover', 'syncPopovers']) {
    assert.ok(!js.includes(forbidden), `no popover logic: ${forbidden}`);
  }

  // All 8 themes + all 9 languages rendered as direct buttons with real full-app i18n
  assert.ok(js.includes('const THEMES = [') && js.includes('renderColorRow()') && js.includes('renderLangList()'));
  for (const id of themes) assert.ok(js.includes(`{ id: '${id}'`), `${id} theme`);
  for (const id of langs) assert.ok(i18n.includes(`id: '${id}'`), `${id} language`);
  assert.ok(i18n.includes("label: 'မြန်မာ'") && i18n.includes('label: \'中文\'') && i18n.includes('label: \'Tiếng Việt\'') && i18n.includes('label: \'ไทย\'') && i18n.includes('label: \'ខ្មែរ\'') && i18n.includes('label: \'Indonesia\'') && i18n.includes('label: \'日本語\'') && i18n.includes('label: \'ລາວ\''));
  assert.ok(i18n.includes("STORE_KEY = 'pasms-lang'") && i18n.includes("document.documentElement.lang"));
  assert.ok(!js.includes('location.reload') && !i18n.includes('location.reload'), 'no full page reload');

  // CSP-safe stylesheet swatch colors, circular icons, hover pop, waving flags, dark dock
  for (const snippet of [
    '.color-btn-row .swatch::before {', 'width: 16px', 'height: 16px', 'aspect-ratio: 1', 'border-radius: 999px', 'background: var(--swatch-color)',
    '.color-btn-row .swatch:hover::before', '.color-btn-row .swatch[aria-pressed="true"]::before', 'transform: scale(1.35)',
    '.color-btn-row .swatch:hover, .lang-btn-row .lang-option:hover { transform: translateY(-1px) scale(1.12);',
    '.lang-btn-row .lang-option:hover .lang-option-flag, .lang-btn-row .lang-option:focus-visible .lang-option-flag { animation: flag-wave .55s ease-in-out infinite;',
    '@keyframes flag-wave {',
    '.swatch[data-theme-set="blue"] { --swatch-color: #1273BF; }',
    '.mode-toggle:hover', '.mode-toggle[aria-pressed="true"]', '.logout-btn:hover',
    '.dock-status:empty { display: none; }',
  ]) assert.ok(css.includes(snippet), `swatch/toggle CSS ${snippet}`);
  assert.ok(!html.includes('style="--swatch-color'), 'CSP-safe no inline styles');
  assert.ok(js.includes("THEME_KEY = 'pasms-theme'") && js.includes("MODE_KEY = 'pasms-mode'"));
  assert.ok(js.includes("DEFAULT_THEME = 'blue'") && js.includes("DEFAULT_MODE = 'light'"));
  assert.ok(js.includes("root.setAttribute('data-theme'") && js.includes("root.setAttribute('data-mode'"));
  assert.ok(js.includes("currentMode === 'dark' ? 'light' : 'dark'"));
  assert.ok(js.includes("label.textContent = dark ? 'Light' : 'Dark'"), 'mode button shows readable Light/Dark label');
  assert.ok(js.includes('setLang(langBtn.dataset.langSet)') && js.includes('applyColorTheme(swatch.dataset.themeSet, currentMode)'));
  assert.ok(js.includes('writePref(THEME_KEY, currentTheme); writePref(MODE_KEY, currentMode);'));
  assert.ok(js.includes('readPref(THEME_KEY, DEFAULT_THEME') && js.includes('readPref(MODE_KEY, DEFAULT_MODE'));
  assert.ok(js.includes('renderColorFace();') && js.includes('renderLanguageFace();'));

  // Log out button wired to trusted sign-out
  assert.ok(controls.includes('id="logoutBtn"') && controls.includes('class="action-label">Log out'), 'visible Log out button');
  assert.ok(js.includes("document.querySelector('#logoutBtn')?.addEventListener('click', signOutAccount)"), 'log out click handler');
  assert.ok(js.includes('await window.sms?.trustedSignOut?.()') && js.includes('await refreshTrusted()'), 'log out clears session and refreshes status');
  assert.ok(js.includes("showDockStatus('Signed out')"), 'log out gives visible confirmation');

  // Default blue theme (background and surfaces, not white)
  assert.ok(css.includes('[data-theme="blue"] { --navy:#1273BF') && css.includes('--bg:#cfe4fb; --surface:#eaf3ff; --surface-2:#dbeaff;'), 'default blue palette');
  assert.ok(css.includes('[data-theme="blue"][data-mode="light"] { --bg: #cfe4fb; --surface: #eaf3ff;'), 'blue light-mode surfaces override white');

  // Accessibility
  assert.ok(css.includes(':focus-visible'), 'focus visible');
  assert.ok(css.includes('forced-colors'), 'forced colors');
  assert.ok(css.includes('prefers-reduced-motion'), 'reduced motion');
});
