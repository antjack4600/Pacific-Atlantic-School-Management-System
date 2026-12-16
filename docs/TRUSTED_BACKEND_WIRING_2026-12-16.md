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

## App-side wiring: blocked on an auth UX decision

The Electron renderer is deliberately forbidden from containing password fields
(`tests/renderer-smoke.test.mjs` secret patterns), so the app cannot simply show a
school-account login form. Options to decide:

- **Loopback sign-in**: app opens the system browser to the PASMS website login, receives a
  token on `http://127.0.0.1:<port>` (no password ever in the app).
- **Main-process credential dialog**: a separate native dialog (not the renderer) asks for
  credentials and the main process keeps the token in memory.
- **Token file for development**: `PASMS_ID_TOKEN` env or a 0600 token file, dev/testing only.

Until that decision, the app stays local-first; the trusted path is complete server-side
and reachable from the website or any client that has an ID token.

## Next

- Decide the sign-in UX above, then wire `sms:*` IPC handlers to `createTrustedClient`
  (portal, grades, finance reads) with local fallback.
- Merge `next-backend-wiring` into `main` after review.
