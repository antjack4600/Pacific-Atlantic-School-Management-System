# Security & Design Review - Addendum: all three surfaces (2026-12-19)

The 2026-12-18 review covered the shared code and the website. This addendum
completes it for the **desktop app renderer** and the **mobile app** (`web/`), and
records the automated design findings for all three surfaces.

## Surfaces checked

| Surface | Security | Design (automated) |
|---|---|---|
| Website (`website/`) | 2026-12-18 review | 7 pages x 3 widths - clean |
| Desktop app (`app/electron/`) | 2026-12-18 review (IPC, sandbox, CSP) | renderer at 1280 - clean after fixes |
| Mobile app (`web/`) | checked below | 1 page at 375 - clean after fixes |

## Desktop app renderer - design findings (fixed)

The theme system (9 color themes) had AA contrast failures: the brand color of
blue/green/orange/pink/teal/red themes was used both as text on light backgrounds
and as a button background with white text, at ratios of 2.8-4.2 (needs 4.5).

- Fixed in `app/electron/style.css`: every failing theme color was darkened to an
  AA-compliant shade (e.g. blue `#168BE8` -> `#1273BF`, orange `#e67a12` -> `#AF5D0E`).
- Static re-check of all 9 themes x brand/text/white-on pairs: **0 failing pairs**.
- The skip link was 42px tall -> `min-height: 44px`.
- Browser re-audit of `renderer.html` at 1280: contrast 0, touch 0, overflow none,
  heading order clean.

## Mobile app (`web/`) - security notes

- **CSP**: `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' https:`
  - `connect-src` was widened from `'none'` on 2026-12-19 to allow enrollment to the
  configured server (same origin or https). No other network capability was added.
- **XSS**: `renderer-mobile.js` writes dynamic values through `esc()`; the enrollment
  message uses `textContent`. `sms-shim.mjs` renders nothing.
- **Storage**: `localStorage` holds school records only (no passwords, no tokens);
  the enrollment endpoint URL is the only config stored.
- **Input validation**: the shim validates grades/attendance/roles with the shared
  `sms-types` validators before writing.
- **Supply chain**: `web/vendor/exceljs.min.js` and `jszip.min.js` are the same bundles
  as the website's (see H-1 in the 2026-12-18 review).
- **Design**: skip link 43px -> 44px (`web/style.css`); re-audit at 375: contrast 0,
  touch 0, overflow none.

## Remaining accepted items

- H-1 (`exceljs`/`unzipper` advisory): no upstream fix.
- L-2 (`sessionStorage` for the website token): needs backend cookie sessions.
- Pixel-level visual judgement needs a human or a vision model; screenshots are in
  `docs/design-review-*` folders.
