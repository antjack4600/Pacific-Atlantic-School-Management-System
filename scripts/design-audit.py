#!/usr/bin/env python3
"""Automated design review helper for the PASMS website.

Captures screenshots at mobile/tablet/desktop widths and runs DOM-level checks
(heading order, contrast, touch targets, overflow, labels, alt text, font sizes).
Outputs JSON findings + PNGs; a human (or vision model) still reviews the images.

  python3 scripts/design-audit.py http://127.0.0.1:8805/website docs/design-review-2026-12-18
"""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8805/website'
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else 'docs/design-review-2026-12-18')
SHOTS = OUT / 'screenshots'
SHOTS.mkdir(parents=True, exist_ok=True)

DEFAULT_PAGES = ['index.html', 'login.html', 'enroll.html', 'school.html', 'settings.html', 'portal.html', 'profile.html']
PAGES = [a for a in sys.argv[3:] if not a.startswith('--')] or DEFAULT_PAGES
WIDTHS = [('mobile', 375, 812), ('tablet', 768, 1024), ('desktop', 1280, 800)]
only = next((a.split('=', 1)[1] for a in sys.argv[3:] if a.startswith('--widths=')), '')
if only:
    WIDTHS = [w for w in WIDTHS if w[0] in only.split(',')]

AUDIT_JS = r"""
() => {
  const out = { overflowX: false, scrollWidth: 0, innerWidth: window.innerWidth, headings: [], contrast: [], touch: [], fontSmall: [], imagesNoAlt: [], inputsNoLabel: [], counts: {} };
  out.overflowX = document.scrollingElement.scrollWidth > window.innerWidth + 1;
  out.scrollWidth = document.scrollingElement.scrollWidth;
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(h => h.offsetParent !== null).map(h => [Number(h.tagName[1]), h.textContent.trim().slice(0, 40)]);
  out.headings = headings.map(([level, text]) => `${'h'.repeat(1)}${level} ${text}`);
  // heading order violations
  out.headingJumps = [];
  let prev = 0;
  for (const [level, text] of headings) { if (prev && level > prev + 1) out.headingJumps.push(`h${prev} -> h${level} (${text})`); prev = level; }

  const srgb = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const effBg = (el) => {
    let node = el;
    while (node && node !== document.documentElement) {
      const st = getComputedStyle(node);
      if (st.backgroundImage && st.backgroundImage !== 'none') return null; // gradient/image: cannot judge from code
      const bg = parse(st.backgroundColor || '');
      if (bg && bg.a > 0.5) return [bg.r, bg.g, bg.b];
      node = node.parentElement;
    }
    const root = getComputedStyle(document.documentElement).backgroundColor;
    const b = parse(root);
    return b && b.a > 0 ? [b.r, b.g, b.b] : [255, 255, 255];
  };
  const ratio = (fg, bg) => { const L1 = lum(fg), L2 = lum(bg); const [hi, lo] = L1 >= L2 ? [L1, L2] : [L2, L1]; return (hi + 0.05) / (lo + 0.05); };
  const seen = new Set();
  for (const el of document.querySelectorAll('p,li,a,span,td,th,label,h1,h2,h3,h4,button,strong,em,small,legend,div')) {
    if (!el.offsetParent) continue;
    const txt = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
    if (!txt) continue;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
    const fg = parse(st.color); if (!fg) continue;
    const bg = effBg(el); if (!bg) continue;
    const size = parseFloat(st.fontSize);
    const bold = Number(st.fontWeight) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const r = ratio([fg.r, fg.g, fg.b], bg);
    const need = large ? 3 : 4.5;
    const key = `${st.color}|${bg.join(',')}|${Math.round(size)}`;
    if (r < need && !seen.has(key)) {
      seen.add(key);
      out.contrast.push({ text: txt.slice(0, 50), ratio: Math.round(r * 100) / 100, need, color: st.color, bg: `rgb(${bg.join(',')})`, size: Math.round(size) });
    }
  }
  for (const el of document.querySelectorAll('a,button,input,select,textarea,[role=button]')) {
    if (!el.offsetParent) continue;
    if (el.type === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.height < 44 || r.width < 24) out.touch.push({ tag: el.tagName.toLowerCase(), text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) });
  }
  for (const el of document.querySelectorAll('p,li,td')) {
    if (!el.offsetParent) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 14) out.fontSmall.push({ size, text: el.textContent.trim().slice(0, 30) });
  }
  for (const img of document.querySelectorAll('img')) { if (!img.hasAttribute('alt')) out.imagesNoAlt.push(img.getAttribute('src')); }
  for (const el of document.querySelectorAll('input:not([type=hidden]),select,textarea')) {
    const id = el.id;
    const labelled = (id && document.querySelector(`label[for="${id}"]`)) || el.closest('label') || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
    if (!labelled) out.inputsNoLabel.push(el.outerHTML.slice(0, 80));
  }
  // visible text elements whose boxes overlap but are not nested
  const boxes = [...document.querySelectorAll('p,li,h1,h2,h3,h4,td,th,label,button,a,span,strong,em')]
    .filter((el) => el.offsetParent && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter((x) => x.r.width > 1 && x.r.height > 1);
  out.overlap = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const A = boxes[i], B = boxes[j];
      if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
      const w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
      const h = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
      if (w > 4 && h > 4) out.overlap.push({ a: A.el.textContent.trim().slice(0, 30), b: B.el.textContent.trim().slice(0, 30), w: Math.round(w), h: Math.round(h) });
      if (out.overlap.length > 8) break;
    }
    if (out.overlap.length > 8) break;
  }
  out.counts = { overlaps: out.overlap.length,  contrasts: out.contrast.length, touch: out.touch.length, fontSmall: out.fontSmall.length, imgsNoAlt: out.imagesNoAlt.length, inputsNoLabel: out.inputsNoLabel.length, headingJumps: out.headingJumps.length };
  return out;
}
"""

results = {}
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome-stable', headless=True)
    for name in PAGES:
        for label, w, h in WIDTHS:
            page = browser.new_page(viewport={'width': w, 'height': h})
            page.goto(f'{BASE}/{name}', wait_until='load', timeout=30000)
            page.wait_for_timeout(400)
            shot = SHOTS / f'review-{name.replace(".html", "")}-{label}-{w}.png'
            page.screenshot(path=str(shot), full_page=True)
            if label == WIDTHS[0][0]:
                audit = page.evaluate(AUDIT_JS)
                results[f'{name} @{w}'] = audit
            page.close()
    browser.close()

(OUT / 'audit.json').write_text(json.dumps(results, indent=2), encoding='utf-8')
for name, r in results.items():
    c = r['counts']
    print(f"{name:14s} overflowX={r['overflowX']!s:5s} contrast={c['contrasts']:2d} touch={c['touch']:2d} font<14={c['fontSmall']:2d} noAlt={c['imgsNoAlt']} noLabel={c['inputsNoLabel']} headingJumps={c['headingJumps']}")
