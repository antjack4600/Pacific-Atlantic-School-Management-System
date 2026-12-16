# Parent-Role + Linked-Child Enforcement Audit (2026-12-16)

Branch: `parent-scope-audit` (from `main` 53fbfee).

## What was audited

Every parent-reachable flow, in all three surfaces:

| Flow | Enforcement | Test |
|---|---|---|
| website `/v1/gradebook` (list grades) | filters to `actor.student_id` | `parent-scope.test.mjs` |
| website `/v1/attendance` | filters to `actor.student_id` | `parent-scope.test.mjs` |
| website `/v1/finance` | filters to `actor.student_id` (entries + balances) | `parent-scope.test.mjs` |
| website `/v1/messages` | parent can only refer to own child; reads only own messages | `parent-scope.test.mjs` |
| website `/v1/analytics` | non-staff requires `student_id`; `me` is the linked child only | `parent-scope.test.mjs` |
| website `/v1/report-card` | non-staff must match `student_id` | `parent-scope.test.mjs` |
| website `/v1/schools/summary` | non-staff see only their own record, no roster | `parent-scope.test.mjs` |
| website `/v1/portal` | parent branch composes the scoped services | `parent-scope.test.mjs` |
| trusted grade store (`sms-store.getGrades`) | parent scope from `/parents` | `parent-scope.test.mjs` |
| trusted parent portal (`getParentPortal`) | linked child from `/parents` | `firebase-trusted.test.mjs` |

## Findings and fixes

1. **`/parents` documents are keyed by `parent_id` with a `uid` field** (written by
   `enrollSchool`), but several flows looked them up as `/parents/{auth uid}`:
   `sms-store.getGrades` and the trusted parent portal. In real data a parent would
   have been denied ("no linked child") - fail-closed, but functionally broken.
   Fixed with one shared helper `pickParentLink(rows, uid)` (`app/parent-link.mjs`) that
   accepts both shapes (keyed by uid or by parent_id with a uid field). Used by
   `sms-store`, `firebase-trusted` and the website actor resolution.
2. **Two sources of truth for the parent-child link** - `users.student_id` (website API
   actor) vs `parents.student_id` (trusted API / grade store). A stale `users.student_id`
   could redirect what a parent sees on the website. The website `resolveActor` now takes
   the child from `/parents` whenever a link exists (fallback to the users field when
   there is none), matching the trusted API. Covered by
   `enrollment-http.test.mjs` ("parent child scope comes from /parents...").
3. No flow was found that let a parent read or act on another child's data; all
   cross-school reads are excluded by `school_id` scoping.

## Verification

- `npm test`: **556 tests, 555 pass, 0 fail, 1 skipped**
- `SMOKE=1 electron . --no-sandbox`: renders (dashboard image loaded), no errors.

## Remaining

- The Electron app's local operator is a single admin (`ACTOR`) - the role-scoped
  portal form there is a local convenience, not a security boundary; trusted scoping
  applies to server-backed flows.
- Firestore rules emulator verification still pending (no emulator installed).
