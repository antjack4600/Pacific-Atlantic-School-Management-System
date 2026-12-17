# Trusted Backend Wiring (2026-12-16)

Branch: `next-backend-wiring` (from `main` b84fb23).

## Done

1. **Parent portal implemented** - `trusted-server.mjs` called `api.getParentPortal(token)`,
   which did not exist (the endpoint would have crashed with a 500). It now exists in
   `firebase-trusted.mjs`:
   - verified actor from the ID token, role from `/users` (server-side `can('portal.read')`),
   - linked child read from `/parents/{uid}.student_id` only (never client-supplied),
   - school-scoped reads of students/classes/grades/attendance for that child,
   - reuses `buildPortal('parent', ...)`; output scrubbed of secret-looking keys.
2. **Trusted API exposed over HTTP** - `trusted-server.mjs` is now a testable handler
   (`createTrustedHandler({ api, allowedOrigin })`) with routes:
   - `GET /healthz`
   - `GET /api/parent/portal`, `/api/grades`, `/api/finance`, `/api/payroll`,
     `/api/staff-attendance`, `/api/audit`, `/api/organizations`
   - `POST /api/reconciliation`, `/api/export`
   - Bearer token required on every `/api` route; exact-origin CORS; no-store; body size cap;
     error mapping (401/403/400/500) that never leaks internals.
3. **Trusted client** - `app/trusted-client.mjs`: `createTrustedClient({ baseUrl, getIdToken })`
   with one method per route; token supplied by the caller, never stored or logged.
4. **Tests** - `tests/trusted-server.test.mjs` (routing/auth/CORS/errors), parent-portal cases in
   `tests/firebase-trusted.test.mjs`, `tests/trusted-client.test.mjs`.
   Full suite: 535 tests, 534 pass, 0 fail, 1 skipped.

## App-side wiring: loopback browser sign-in (approved by Anthony)

The Electron renderer is forbidden from containing password fields
(`tests/renderer-smoke.test.mjs` secret patterns), so sign-in happens in the system browser:

1. `sms:trustedSignIn` (main process) starts a one-shot receiver on `127.0.0.1:<random port>`
   (`app/loopback-auth.mjs`) with a random `state` nonce,
2. opens `loginUrl?redirect_uri=http://127.0.0.1:<port>/&state=<nonce>` in the browser,
3. after a successful login the website (`website/login.js`) redirects to
   `http://127.0.0.1:<port>/callback#state=...&id_token=...` - only an exact 127.0.0.1 origin,
   token in the fragment so it never reaches a web server,
4. the callback page POSTs the fragment to `/token`; the receiver rejects a wrong/missing
   state and resolves exactly once (5 minute timeout).

Config: `userData/trusted-backend.json` (mode 600) holds ONLY `serverUrl` + `loginUrl`
(`app/trusted-config.mjs`). The signed-in session is memory-only in the main process - no
token is ever written to disk, and the renderer never sees it.

IPC (preload `window.sms`): `trustedConfigGet`, `trustedConfigSet`, `trustedSignIn`,
`trustedSignOut`, `trustedParentPortal`. Settings tab has the URLs + sign-in/out; the Portal
tab shows "Open online parent portal" once signed in (renders with the same portal view).

## Tests

`tests/trusted-server.test.mjs`, `tests/trusted-client.test.mjs`, `tests/trusted-config.test.mjs`,
`tests/loopback-auth.test.mjs`, `tests/trusted-app-wiring.test.mjs`, parent-portal cases in
`tests/firebase-trusted.test.mjs`. Full suite 545 tests, 544 pass, 0 fail, 1 skipped.
Runtime: `SMOKE=1 electron .` renders; website pages load with no console errors.

## Grades/finance reads (added 2026-12-17)

- `app/electron/trusted-flows.mjs` switches the `sms:getGrades` and `sms:getFinance`
  IPC handlers to the trusted API whenever a session exists, and keeps the local-first
  path otherwise. Responses carry `source: 'trusted' | 'local'`; the Finance tab shows it.
- The trusted finance response is normalized back to the local view (records, totals,
  balance, aging, by period/account) and scrubbed; no client role or unknown args are
  forwarded to the server.
- Tests: `tests/trusted-flows.test.mjs`, wiring checks in `tests/trusted-app-wiring.test.mjs`.
  Full suite 561 tests, 560 pass, 0 fail, 1 skipped; Electron `SMOKE=1` renders.

## Next

- Merge into `main` after review.
- Remaining PASMS items need outside resources: payments, iOS, legal review, rules emulator.
