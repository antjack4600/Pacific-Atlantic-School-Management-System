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
