# PASMS Logo + Attendance Contrast — Short Design

**Status:** Approved (2026-12-06)
**Scope:** PASMS only; no other project/product changes; no other branding changes.

## Goal

Make the supplied company logo reliably visible as the single brand mark throughout the app, and make attendance state clearly readable/accessible. Keep working functional images (e.g. dashboard art) unless separately removed.

## Current findings

- `app/electron/renderer.html` references `../assets/logo.svg`, but no `app/assets/` exists.
- Actual logo is at repo `assets/logo.svg` (currently unstaged-deleted) or supplied root `pacific_atlantic_school_management_logo.svg`; `cmp` shows they differ.
- `renderer.js` hides `#logo` on load error.
- `app/electron/main.mjs` `logoPath()` checks `app.getAppPath()/assets`, but no `assets/logo.svg` exists.
- `package.json` packaging `linux.icon`/`icon` uses `pacific_atlantic_school_management_logo.svg`, not the app canonical asset.
- `#attendanceModeToggle` lacks `aria-pressed`; CSS selectors do not match rendered markup; state is not high-contrast/forced-colors-safe.
- Per-class `.take-attendance-btn` marks all present; copy should say that clearly.

## Approaches considered

1. **Minimal targeted fix (chosen):** canonical `assets/logo.svg`; correct renderer path; app/window/package icons use it; don’t hide logo on error; restyle attendance. No data-model changes.
2. Canonical root supplied SVG + package inclusion changes. More invasive; rejected.
3. CSS-only restyle. Doesn’t fix missing logo; rejected.

## Design

- One canonical company logo: `assets/logo.svg`, populated from supplied `pacific_atlantic_school_management_logo.svg`.
- App `<img id="logo" ... src="../../assets/logo.svg">`, explicit width/height, `alt=""`, no hide-on-error. Visible app title already names app.
- `main.mjs logoPath()` prefers `assets/logo.svg`.
- `package.json` `linux.icon` and `icon` use `assets/logo.svg`; `build.files` already includes `assets/**`.
- Native `#attendanceModeToggle`, `aria-pressed`, `.attendance-mode-toggle`, `.on`, high-contrast `forced-colors`, `prefers-reduced-motion`, 44px min target. State not color-only.
- Per-class action copy **Mark all present**; no per-student absent behavior added.
- No changes to `sms/grading.mjs`, attendance statuses `present | absent | tardy | leave`, `/grades`, Firebase, payment, or other projects.

## Non-goals

- No other logo removal/renaming beyond app canonical usage; no dashboard art removal.
- No attendance data-model change; no new “absent” per-class action.
- No build/secrets changes.
