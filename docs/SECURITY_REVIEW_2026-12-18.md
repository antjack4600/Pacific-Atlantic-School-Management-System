# PASMS Security & Design Review (2026-12-18)

Scope: the PASMS repository (`main` @ b8a7600 + the branches reviewed today): Electron app
(`app/electron/`), browser-safe services (`app/`), shared grading core (`sms/`), website
(`website/`), mobile shell (`web/`), scripts and rules (`firestore*.rules`).

Method: OWASP ASVS (L1-L2), CWE Top 25, OWASP WSTG, STRIDE, NIST SSDF, SLSA, dependency audit,
secrets scan, data-flow review of every renderer sink and server entry point. Findings were
re-checked before reporting (self-verification pass).

## Findings summary

| Severity | Count | IDs |
|---|---|---|
| 🔴 Critical | 0 | - |
| 🟠 High | 1 | H-1 (dependency) |
| 🟡 Medium | 2 | M-1, M-2 |
| 🔵 Low | 4 | L-1..L-4 |
| ⚪ Info | 4 | I-1..I-4 |

No exploitable vulnerability was found in the application code itself. The High finding is a
transitive dependency advisory with no upstream fix.

## High

**H-1 - `unzipper` Zip Slip via exceljs (dependency).** Confidence: High.
`npm audit` reports GHSA-2756-j7rr-9464 (arbitrary file write through a sibling-prefix path
check) in `exceljs/node_modules/unzipper` (also `uuid`, `glob`/`rimraf` moderate).
Risk here: exceljs is used to READ workbooks (never to extract archives to disk with
attacker-chosen paths), so exposure is low. No non-breaking upstream fix exists.
Recommendation: keep exceljs pinned; never call its zip extraction on untrusted archive paths;
re-check when exceljs ships a fix.

## Medium

**M-1 - Enrollment endpoint trusts any origin by default.** Confidence: High.
`app/enrollment-server.mjs` defaults `corsOrigin` to `*` and the enrollment secret is optional
(rate limiting only). A public deployment could receive cross-origin enrollment requests.
Recommendation: set `PASMS_ENROLL_CORS` to the website origin and require
`PASMS_ENROLLMENT_SECRET` in production (the server already refuses to start without it when
`NODE_ENV=production`).

**M-2 - No email-verification enforcement outside the login page.** Confidence: Medium.
The login page gates unverified school accounts, but other website pages trust
`sessionStorage`. A user who skips the login page (or an XSS on another page) would not be
gated. Recommendation: check the `email_verified` claim on every page that reads the session,
or move the session into an httpOnly cookie via the backend.

## Low

- **L-1** - `Math.random()` used for record IDs in finance/payroll/message/audit (`CWE-338`).
  IDs are not secrets; use `crypto.randomUUID()` for consistency.
- **L-2** - Website keeps the ID token in `sessionStorage` (cleared when the tab closes).
  Acceptable given no XSS sinks were found, but a cookie-based session would be stronger.
- **L-3** - No account deletion or data-download flow exists (legal requirement for a school
  product; see Legal below).
- **L-4** - No privacy policy or terms pages on the website.

## Info

- **I-1** - No cookie banner is needed today: the website loads zero third-party/tracking
  scripts and uses no cookies (only essential `sessionStorage`).
- **I-2** - Firestore rules are not emulator-verified (the rules test is skipped: no emulator).
- **I-3** - No CI/CD pipeline or signed builds in the repo (SLSA level 1 at best).
- **I-4** - `Math.random` in `makeGeneratedUsername` (usernames, not secrets).

## Verified secure (no finding)

- **XSS / renderer**: all 27 `innerHTML` uses in `app/electron/renderer.js` interpolate through a
  correct `escapeHtml`; no `insertAdjacentHTML` / `document.write` in the website; the Electron
  renderer runs a strict CSP (`script-src 'self'`, no remote content).
- **Injection**: no `eval` / `new Function`; no `child_process` call with user input; data layer is
  JSON/Firestore (no SQL).
- **Electron**: contextIsolation on, sandbox on, nodeIntegration off, IPC arguments validated,
  backup paths never renderer-supplied, `openExternal` only for the validated login URL.
- **Secrets**: no keys/tokens/passwords in tracked source (vendor bundles and test fakes
  excluded). Firebase web API keys are public identifiers by design, not secrets.
- **Authentication**: scrypt password hashing with per-user salt, password policy (10+ chars,
  upper/lower/digit), CSPRNG for generated credentials, suspended accounts rejected,
  length-independent secret comparison for the enrollment secret.
- **Authorization**: server-built actors (never client roles), default-deny `can()`, school
  scoping, and the parent/linked-child audit run today across 10 flows (fixed the `/parents`
  lookup and a stale `users.student_id` source of truth).
- **Trusted API**: exact-origin CORS, Bearer required, body caps, no internal error details.
- **STRIDE**: Spoofing - verified tokens + server roles; Tampering - server-side writes and
  no client role; Repudiation - append-only audit collection; Information disclosure - secret
  scrubbing on reads/exports; DoS - body caps and rate limits; Elevation - default-deny `can`.

## Design and usability (what could be verified)

- Semantic HTML with landmarks, skip links, labelled inputs, `aria-live` status regions, dark
  theme tokens, responsive nav. All 13 website pages load with 0 console errors and 0 failed
  requests (browser check today).
- Not verifiable in this session: pixel-level visual judgment (the model cannot see rendered
  images); a human or vision-model pass on screenshots is recommended.

## Legal / compliance gaps (needs Anthony + a lawyer)

- COPPA/FERPA: the product stores minors' data; a privacy policy, terms of service, verifiable
  parental consent process, data-retention statement and account-deletion flow are required
  before real schools use it. A draft exists at `docs/LEGAL_AND_FERPA_DISCLAIMER_DRAFT.md`.
- No cookie/tracking consent is needed while no third-party scripts are used; that changes the
  day analytics are added.

## Recommended remediation order

1. Require the enrollment secret + exact CORS origin in production (M-1).
2. Gate unverified accounts on every session page (M-2).
3. Privacy policy, terms, account deletion (L-3, L-4).
4. Replace `Math.random` IDs (L-1).
5. Re-check exceljs/unzipper when upstream fixes land (H-1).

## Remediation applied (2026-12-18)

| ID | Status | Change |
|---|---|---|
| H-1 | Accepted risk | Dependency has no non-breaking upstream fix; exceljs only reads selected workbooks, never extracts untrusted archives to disk. Re-check when exceljs updates. |
| M-1 | Fixed | `enrollment-server.mjs` refuses wildcard CORS and requires the enrollment secret when `NODE_ENV=production`. |
| M-2 | Fixed | `website/session.js` guard: expired tokens are cleared and real-email accounts with unconfirmed email are sent back to login. Used by school/profile/settings/onboarding/portal pages and the login page's existing-session path. |
| L-1 | Fixed | Record-id suffixes use `app/random-id.mjs` (`crypto.getRandomValues`) instead of `Math.random`. |
| L-2 | Accepted | Token stays in `sessionStorage` (tab-scoped, cleared on close). Mitigated by the strict CSP and the absence of XSS sinks; a proper fix needs backend-issued httpOnly cookie sessions. |
| L-3 | Partially fixed | `POST /v1/account/deletion-request` records the request on the school (idempotent, school admin only) and the Settings page has the request button; the operator completes the deletion after retention review. |
| L-4 | Fixed (draft) | `website/privacy.html` and `website/terms.html` added and linked from every website page. Both are clearly marked drafts pending legal review. |

Tests: `tests/security-review-fixes.test.mjs`, deletion-request case in `tests/school-dashboard.test.mjs`.
