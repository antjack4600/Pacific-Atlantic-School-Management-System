# PASMS Security & Visual Design Review — Gap Report (2026-12-19)

Scope reviewed/applied: **website** (`website/`), **desktop app** (`app/electron/`), **mobile app** (`web/` + `android/` Capacitor shell).  
Prompt: `/home/anthony/Documents/Handoffs_Prompts/security_review_prompt.txt`.  
Baseline: US/EU user assumed. **Legal text is baseline only** (user asked to ignore legal issue for now and return later).

## Status summary
| Surface | Status | Evidence |
|---|---|---|
| Website | Previously fixed + smoke-tested (this session history) | cookie banner blocks non-essential storage/scripts until choice; privacy/terms pages; focus-visible/reduced-motion; local Playwright smoke (earlier). |
| Desktop (Electron) | Previously fixed + tests pass | Electron CSP/hardening confirmed; renderer innerHTML XSS surfaces replaced with safe DOM/`setSafeHTML`; IPC roster/assignment handlers; `npm test` passes. |
| Mobile (Capacitor/web) | **Fixed in this pass** | `web/index.html`/JS/CSS/privacy/terms updated; Android manifest hardened; local Playwright smoke passed (no page errors). |

## Fixes applied in this pass (mobile)

### Security
- Android `AndroidManifest.xml`: set `android:allowBackup="false"`, `android:fullBackupContent="false"`, `android:dataExtractionRules="@xml/data_extraction_rules"`, `android:usesCleartextTraffic="false"`, added `android:networkSecurityConfig`.
- Added `android/app/src/main/res/xml/network_security_config.xml`: cleartext disabled by default; localhost/127.0.0.1/10.0.2.2 allowed only for local dev.
- Tightened `android/app/src/main/res/xml/file_paths.xml` to narrower paths (`external-cache-path`, `cache-path`, `files-path`) instead of broad external-path `.`.
- Mobile web enrollment: requires HTTPS endpoint (HTTP allowed only for localhost dev) to protect school enrollment data in transit.
- Added basic input length limits (HTML `maxlength` + JS checks) for enrollment fields.
- Removed placeholder `innerHTML` construction in `web/renderer-mobile.js`; uses DOM APIs/textContent (XSS-hardening consistency).
- Confirmed no third-party analytics/tracking pixels/scripts in mobile web (`web/index.html`, `renderer-mobile.js`, `sms-shim.mjs`).
- Mobile CSP remains strict (`default-src 'self'`; `object-src 'none'`; `base-uri 'none'`; `form-action 'none'`; no remote script sources).

### Design / accessibility / usability
- Added mobile footer legal links (Privacy Policy / Terms of Service) and "no tracking or analytics" notice.
- Added local `web/privacy.html` and `web/terms.html` (baseline US/EU/COPPA-aware school context; review by counsel needed).
- Kept skip link, labels, aria-live status, 44px touch targets, focus-visible, reduced-motion, contrast/dark-mode styles.
- Fixed broken logo path for packaged mobile web (`assets/logo.svg`).

## Checklist gap report (by framework)

### OWASP ASVS 5.0.0
- **L1 (partially addressed):** input validation present for enrollment/grades/imports; output encoding/safe DOM in desktop/mobile; auth exists in server/desktop flows; CSP present in desktop/mobile web; Android cleartext/backup hardened. **Gaps:** full ASVS audit not completed; no formal session/token review on every mobile API path (mobile is local-first + enrollment only); rate limiting/abuse controls depend on server deployment; file upload surfaces not fully audited in this pass.
- **L2/L3:** not fully validated (requires threat model, pentest, authenticated role-matrix testing, crypto/key management review).

### MITRE CWE / Top 25
- **Addressed/mitigated:** XSS-risky innerHTML in desktop renderer replaced; enrollment URL scheme restricted; Android backup/cleartext exposure reduced; CSP/security headers (API/desktop). 
- **Remaining/needs review:** full IDOR/authZ matrix for every API endpoint (server has checks but not exhaustively re-proven here); CSRF relevance for cookie-based web flows; dependency CVEs (see SLSA/deps); logging/monitoring completeness; file upload validation where applicable.

### NIST SSDF v1.1
- **Plan:** partial (threat notes/STRIDE-lite below; no full threat model doc). **Build:** code review/fixes applied. **Test:** automated tests pass (`npm test`), mobile smoke test passed. **Deploy:** Android hardening improved; production deployment config not audited. **Document:** this report + existing handoff/docs.

### OWASP WSTG 4.2
- **INFO/CONF/IDNT/AUTHN/AUTHZ/INPV/ERRH/CRYP/SESS/CONFIG:** spot-checked by code inspection + smoke tests. **Gaps:** no full dynamic DAST/authenticated WSTG run, no proxy-based session/authZ fuzzing, no production header scan.

### SLSA 1.2
- **Gap:** no build provenance/attestation, no reproducible-build guarantee, no signed artifact pipeline. **Current:** source in git; npm lockfile present.

### CIS Benchmarks
- **Gap:** no server/container/OS hardening audit performed. Android app manifest hardened for obvious mobile settings only.

### STRIDE (high-level)
- **Spoofing:** server auth exists; mobile enrollment uses user-provided endpoint (HTTPS enforced). Gap: no MFA/strong auth review.
- **Tampering:** HTTPS required for mobile enrollment; CSP present. Gap: integrity/provenance.
- **Repudiation:** limited audit logging review.
- **Information disclosure:** Android backup/cleartext disabled; no tracking; secrets not committed. Gap: full data classification/retention enforcement.
- **DoS:** not assessed (rate limits/WAF not verified).
- **Elevation of privilege:** role checks exist in code paths but full role-matrix test not completed.

## Visual design / usability / accessibility
- **Addressed:** consistent focus-visible, reduced-motion, contrast-minded palette, skip links, labels, 44px targets, legal links, clear status messages.
- **Gaps:** no full WCAG 2.2 AA audit with screen reader/manual keyboard-only pass across every screen; no user testing; mobile has limited feature parity (many panels intentionally desktop/web-only placeholders).

## Legal / compliance
- **Done:** no tracking pixels/analytics/third-party marketing scripts in website/mobile code paths reviewed; cookie consent/banner present on website; privacy/terms pages present on website and mobile.
- **Gaps (deferred by user):** legal text needs counsel review; COPPA/FERPA/GDPR school agreements/DPA/parental-consent workflow not implemented as legal process; account deletion/export workflow not fully productized; data retention/deletion automation not verified end-to-end.

## Dependency risk
- `npm audit --omit=dev` previously reported **6 moderate** vulnerabilities in `exceljs` chain (minimatch/glob/archiver/readdir-glob) after `unzipper` override removed high vuln. Not force-fixed (breaking). Recommend planned upgrade/replacement.

## Recommended next fixes
1. Run authenticated role-matrix/authZ tests for all API endpoints (OWASP ASVS V4/V8, WSTG-AUTHZ).
2. Add/verify rate limiting, audit logging, and security headers at deployed edge (nginx/Cloud Run).
3. Plan `exceljs` replacement/upgrade path; add dependency scanning in CI.
4. Complete legal counsel review + DPA/COPPA/FERPA/GDPR processes; add account/data deletion & export flows where required.
5. Perform manual WCAG 2.2 AA keyboard/screen-reader pass on desktop/mobile/website critical flows.

## Follow-up fixes applied (same day)

- **AuthZ role-matrix tests added:** `tests/enrollment-http-authz-matrix.test.mjs` verifies unauthenticated access denied, suspended accounts denied, student cannot delete another user, admin export works, delete requires `confirm:true`, self-delete anonymizes account, and POST flood returns 429 when rate-limited.
- **Server rate limiting:** enrollment handler now rate-limits all POST requests when `rateLimit` is configured (plus endpoint-specific checks); trusted-server also supports `rateLimit` and returns 429 with `Retry-After`.
- **Audit logging:** account export/delete actions write `audit_logs` records (best-effort). Deployment hardening doc added (`docs/DEPLOYMENT_HARDENING.md`) covering TLS/WAF/reverse-proxy headers/rate-limit/secret handling.
- **Data export/delete workflow:** added `GET /v1/account/export` and `POST /v1/account/delete` (confirm required, role-checked, soft-delete/anonymize + auth delete best-effort) and website Settings UI controls (`website/settings.html`).
- **Legal docs (website):** rewrote baseline US/EU Privacy Policy and Terms of Service; added `website/cookie-policy.html`; cookie banner links to Cookie/Privacy/Terms; footers updated across website pages. (Still baseline — counsel review recommended.)
- **SLSA/provenance:** added `.github/workflows/supply-chain.yml` (npm ci, tests, checksums, dependency tree artifact, GitHub build-provenance attestation).
- **Dependency vulns:** `exceljs` transitive moderate vulns (glob/uuid/archiver chain) remain; npm audit fix requires breaking downgrade. Overrides to patched major versions were tested but caused broader breakage/risk; left unchanged and documented. Recommend replacing `exceljs` or isolating parsing in a sandboxed worker with pinned patched chain after compatibility test.

## Remaining (requires external/production action)
- Full external authenticated DAST/pentest against deployed staging/prod (ZAP/Burp + manual WSTG) — cannot be truthfully "run" inside this local-only session; local authZ/negative tests were added and passed.
- Production WAF/TLS/rate-limit enforcement must be configured at edge (see `docs/DEPLOYMENT_HARDENING.md`).
- SLSA workflow is added but provenance/signing executes in GitHub Actions on push.
- Legal text still needs qualified counsel review and jurisdiction-specific DPA/FERPA/COPPA school agreements.
