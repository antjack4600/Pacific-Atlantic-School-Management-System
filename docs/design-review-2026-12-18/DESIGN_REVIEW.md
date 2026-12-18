# Design Review: PASMS website

Reviewed against: the site's own design system (`website/style.css` tokens) and the
accessibility criteria of the review prompt (no `.design/DESIGN_BRIEF.md` exists).
Date: 2026-12-18

## Screenshots Captured

21 full-page screenshots at three widths for 7 pages (index, login, enroll, school,
settings, portal, profile), in `docs/design-review-2026-12-18/screenshots/`:

| Pattern | Breakpoint |
|---|---|
| `review-<page>-mobile-375.png` | Mobile (375x812) |
| `review-<page>-tablet-768.png` | Tablet (768x1024) |
| `review-<page>-desktop-1280.png` | Desktop (1280x800) |

> The screenshots are on disk for a human or vision-model pass. This session's model cannot
> see images, so the review below is based on automated DOM checks
> (`scripts/design-audit.py` -> `audit.json`) plus source review.

## Summary

The site has a consistent, calm visual system (navy gradient hero, white surfaces, system
fonts, one blue accent). Automated checks found real accessibility problems - low-contrast
accent colors and small touch targets - which were fixed during this review. After the fixes
every page passes contrast (WCAG AA), has no horizontal overflow, no missing alt text, no
unlabeled inputs and no heading-order jumps.

## Must Fix (fixed in this review)

1. **Accent contrast failures**: `--blue:#2b6fff` was 4.36:1 on white (needs 4.5:1) and the
   orange grading badge `#c97a1f` with white text was 3.34:1.
   _Fixed_: `--blue:#1a56db` (6.18:1), grading orange `#8a4f0c` (6.55:1), dark-mode links
   `#7fb0ff` (8.45:1 on navy).
2. **Touch targets under 44px on mobile**: footer/nav/auth links (26px tall) and small buttons
   (42px). _Fixed_: 44px minimum hit area for repeated links and buttons on screens <= 720px.

## Should Fix

1. **Inline text links** ("Download / open ->", "Log in" in prose) are 22px tall. WCAG 2.5.8
   exempts inline links in a sentence; leaving them keeps the text flow.
2. **Eyebrow labels at 12.5px** ("School Management System", "School enrollment"). They are
   labels, not body text, but 13-14px would read better on mobile.

## Could Improve

1. A `.design/DESIGN_BRIEF.md` does not exist - writing one would make future reviews
   measurable against an explicit aesthetic direction.
2. Visual states (hover/focus) are styled but not captured systematically; add them to the
   screenshot set when a browser MCP is available.

## What Works Well

- One coherent token system (`--navy`, `--blue`, `--bg`, `--surface`, `--ink`, `--muted`) with
  dark-mode overrides; components reuse it instead of hardcoding colors.
- Focus-visible outlines on every interactive element; skip links; landmarks; `aria-live`
  status regions; labeled form fields.
- No third-party scripts, no tracking, no cookies - the privacy page can honestly say so.
- Responsive without horizontal scroll at 375px on every checked page.

## Verification

- After the fixes: contrast findings 0 on all 7 pages; touch-target findings only the inline
  links above; `overflowX=false` on every page.
- Full test suite green (573 tests, 0 fail).
