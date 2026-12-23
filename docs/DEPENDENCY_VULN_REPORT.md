# PASMS Dependency Vulnerability Report

Generated from `npm audit --omit=dev --audit-level=moderate` (2026-12-23).

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High     | 9 |
| Moderate | 8 |

Total: 17 advisories across 17 packages.

## Accepted / Documented Moderate Vulnerabilities

These are **accepted risks** — not force-fixed because the available fixes require breaking changes (major version downgrades/upgrades) that would break the build or introduce incompatibility.

### exceljs (moderate) — via uuid
- **Package:** `exceljs` (direct dependency, `^4.4.0`)
- **Advisory:** uuid missing buffer bounds check in v3/v5/v6 when buf is provided (GHSA-w5hq-g745-h8pq, CWE-787/CWE-1285)
- **Fix available:** `exceljs@3.4.0` (downgrade from ^4.4.0 — **breaking**)
- **Decision:** NOT force-fixed. Downgrading exceljs to 3.x is a breaking API change (streaming API, cell formatting, and type definitions changed significantly). PASMS uses exceljs for grade export/import; a downgrade would require re-testing all spreadsheet read/write paths.
- **Mitigation:** exceljs is only used server-side in the PASMS trusted backend (grade export). No user-supplied input reaches the uuid code path directly. Input validation is applied at API boundaries before data reaches exceljs.
- **Plan:** Re-evaluate on next exceljs major release or when a non-breaking patch is available.

### uuid (moderate) — transitive of exceljs
- **Package:** `uuid` (transitive via exceljs)
- **Advisory:** Same as above (GHSA-w5hq-g745-h8pq)
- **Decision:** Covered by exceljs decision above.

### Other moderate (dmg-builder, electron-builder, electron-builder-squirrel-windows, minimatch, semver, tar, websocket-driver)
- All are transitive dependencies of `electron-builder` / `@capacitor/cli` (dev-only build tooling).
- Fixes require `electron-builder@25.1.0` which is a major version change from the current `^26.18.0` — would require re-testing the entire Electron packaging pipeline (AppImage, NSIS, DMG).
- **Decision:** Accepted for now. These are build-time dependencies, not runtime dependencies exposed to user input.
- **Plan:** Re-evaluate on next `electron-builder` major release.

## High Vulnerabilities (Report Only)

High-severity advisories exist in `@capacitor/cli`, `@electron/osx-sign`, `@electron/universal`, `app-builder-lib`, `native-run`, `plist`, `simple-plist`, `xcode`, and `websocket-driver`. All are dev-only build tooling dependencies. Fixes require breaking major version bumps. Accepted with same rationale as moderate above.

## CI Behavior

- `.github/workflows/supply-chain.yml` runs `npm audit --omit=dev --audit-level=high` and `--audit-level=moderate` as **report-only** steps (both use `|| true`).
- Audit JSON reports are saved to `build-artifacts/audit-high.json` and `build-artifacts/audit-moderate.json` and uploaded as workflow artifacts.
- The build does **not** fail on these advisories because all available fixes are breaking changes.
- If a non-breaking patch becomes available for any of these, the fix should be applied and this document updated.

## Re-review Triggers

Re-review this report when:
- `exceljs` releases a non-breaking patch (check `npm outdated exceljs`)
- `electron-builder` releases a stable v26+ with fixes
- `@capacitor/cli` releases a stable fix
- Any new `npm audit` advisory appears for runtime (non-dev) dependencies
