import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

test('canonical company logo is present, correctly referenced, sized, and not hidden on error', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const main = read('app/electron/main.mjs');
  const pkg = JSON.parse(read('package.json'));
  const logo = read('assets/logo.svg');

  assert.ok(logo.includes('<svg'), 'canonical logo is SVG');
  assert.ok(logo.includes('Pacific Atlantic School Management System'), 'canonical logo names PASMS');
  assert.match(html, /<img[^>]+id=["']logo["'][^>]+src=["']\.\.\/\.\.\/assets\/logo\.svg["']/, 'renderer uses app/electron -> root assets path');
  assert.doesNotMatch(html, /src=["']\.\.\/assets\/logo\.svg["']/, 'no missing app/assets path');
  assert.match(html, /<img[^>]+id=["']logo["'][^>]+width=["']40["'][^>]+height=["']40["']/, 'explicit dimensions avoid layout shift');
  assert.match(html, /<img[^>]+id=["']logo["'][^>]+alt=["']["']/, 'decorative alt because visible app title names app');
  assert.equal((html.match(/<img[^>]+src=["'][^"']*logo[^"']*["']/g) || []).length, 1, 'one canonical logo image; no duplicate logo');
  assert.doesNotMatch(js, /#logo[\s\S]*style\.display\s*=\s*["']none["']/, 'logo is not hidden on error');
  assert.doesNotMatch(js, /addEventListener\(["']error["'][\s\S]*this\.style\.display\s*=\s*["']none["']/, 'no CSP-safe hide-on-error fallback');

  const logoPath = main.match(/function logoPath\(\) \{[\s\S]*?\n\}/)?.[0] ?? '';
  assert.ok(logoPath.includes('assets'), 'window icon searches assets');
  assert.ok(logoPath.includes('logo.svg'), 'window icon prefers canonical logo.svg');
  assert.equal(pkg.build.linux.icon, 'assets/logo.svg', 'Linux packaged icon uses canonical logo');
  assert.equal(pkg.build.icon, 'assets/logo.svg', 'packaged app icon uses canonical logo');
  assert.ok(pkg.build.files.includes('assets/**'), 'packaged app includes assets');
  assert.match(html, /class=["']dashboard-art["']/, 'functional dashboard art is preserved');
});

test('attendance present state is visible, contrasting, keyboard accessible, and not color-only', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const css = read('app/electron/style.css');
  const types = read('sms/sms-types.mjs');

  assert.match(html, /<button[^>]+type=["']button["'][^>]+id=["']attendanceModeToggle["'][^>]+aria-pressed=["']false["']/, 'native toggle exposes initial state');
  assert.match(html, /class=["'][^"']*attendance-mode-toggle[^"']*["']/, 'toggle class matches CSS');
  assert.match(html, /id=["']attendanceModeState["'][^>]*class=["']attendance-mode-state["']/, 'state class matches CSS');
  assert.ok(js.includes('setAttribute(\'aria-pressed\'') || js.includes('setAttribute("aria-pressed"'), 'aria-pressed stays synchronized');
  assert.ok(js.includes("window.sms.setAttendanceMode({ staff_id: sid, on })"), 'attendance IPC payload unchanged');
  assert.ok(js.includes("window.sms.takeClassAttendance({ class_id, status: 'present' })"), 'class attendance IPC payload unchanged');
  assert.ok(js.includes('Mark all present'), 'per-class action clearly marks all present');
  assert.ok(js.includes('Present') && js.includes('Not present'), 'present/not-present text is not color-only');
  assert.ok(css.includes('.attendance-mode-toggle.on') || css.includes('#attendanceModeToggle.on'), 'on state styling matches rendered button');
  assert.ok(css.includes('forced-colors'), 'forced-colors fallback');
  assert.ok(css.includes('prefers-reduced-motion'), 'reduced-motion preference respected');
  assert.ok(css.includes(':focus-visible'), 'visible keyboard focus');
  assert.ok(css.includes('min-height: 44px') || css.includes('min-height:44px'), '44px minimum targets');
  assert.match(css, /\.take-attendance-btn[\s\S]*?min-height:\s*44px/, 'class attendance button has 44px target');
  assert.doesNotMatch(css, /\.attendance-mode-toggle\.on\s*\{[^}]*background:\s*#2e9e5b/, 'not only legacy green match');
  assert.ok(types.includes("'present'") && types.includes("'absent'"), 'attendance statuses remain present/absent');
  assert.doesNotMatch(js, /Mark all present[\s\S]*window\.sms\.takeClassAttendance\(\{[^}]*status:\s*["']absent["']/, 'no per-class absent added');
});
