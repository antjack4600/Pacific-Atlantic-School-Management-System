# PASMS Logo + Attendance Contrast Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore one canonical supplied company logo everywhere PASMS shows branding, and make attendance present/not-present state visually and programmatically clear without changing attendance data.

**Architecture:** Use `assets/logo.svg` as the only app/window/package brand asset; fix renderer paths and stop hiding it. Keep attendance IPC/data unchanged; only renderer markup/CSS/JS and static/runtime tests change. Preserve functional dashboard art.

**Tech Stack:** Electron 45, vanilla HTML/CSS/JS, Node `node:test`, existing `SMOKE=1` packaged smoke, electron-builder `npm run dist`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-06-pasms-logo-attendance-design.md`

## Global Constraints

- PASMS only; no other project/product; no Pedalion.
- No secrets; no remote content; keep CSP locked; no payment; no Firebase changes.
- No grading changes; `sms/grading.mjs` `gradeFromPercent` remains single authority; no `class_id` grade changes.
- Attendance statuses remain `present | absent | tardy | leave`; no data-model change.
- One canonical company logo `assets/logo.svg`; no other brand logo; `alt=""` because visible app title names app.
- Preserve functional `assets/dashboard.svg` unless separately removed.
- Native `<button type="button">`; no inline event handlers; no color-only state; `aria-pressed`; `forced-colors`; `prefers-reduced-motion`; `:focus-visible`; min target 44px.
- No new dependencies.
- TDD: failing test first; fresh verification before claims.

## Review Focus

1. **Missing logo asset:** `assets/logo.svg` missing → logo must not be hidden; runtime `#logo.complete && naturalWidth > 0`. (Task 1)
2. **Wrong relative path/packaged app:** `app/electron` → `../../assets/logo.svg`; packaged `files` includes `assets/**`. (Task 1)
3. **Dark/forced colors:** `.on` not low-contrast; `@media (forced-colors: active)` system keywords. (Task 2)
4. **Narrow screens/reduced motion:** 44px targets; no horizontal scroll; reduced-motion remains. (Task 2)
5. **Keyboard/AT state:** native button; `aria-pressed`; text state; not color-only. (Task 2)

---

### Task 1: Canonical logo + packaged app icon

**Files:**
- Modify: `app/electron/renderer.html`
- Modify: `app/electron/renderer.js`
- Modify: `app/electron/main.mjs`
- Modify: `app/electron/style.css`
- Modify: `package.json`
- Create/Modify: `assets/logo.svg`
- Create: `tests/ui-branding-attendance.test.mjs`
- Source for copy (read-only): `pacific_atlantic_school_management_logo.svg`

**Interfaces:**
- Consumes: supplied company SVG `pacific_atlantic_school_management_logo.svg`.
- Produces: `assets/logo.svg`; `#logo` `src="../../assets/logo.svg"`; `logoPath()` returns `app.getAppPath()/assets/logo.svg` first; no logo hide-on-error.

- [ ] **Step 1: Write failing test**

Create `tests/ui-branding-attendance.test.mjs` with static assertions (no secrets):

```js
test('canonical company logo is present, correctly referenced, and not hidden on error', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const main = read('app/electron/main.mjs');
  const pkg = JSON.parse(read('package.json'));
  const logo = read('assets/logo.svg');
  assert.ok(logo.includes('<svg'));
  assert.ok(logo.includes('Pacific Atlantic School Management System'));
  assert.match(html, /<img[^>]+id=["']logo["'][^>]+src=["']\.\.\/\.\.\/assets\/logo\.svg["']/);
  assert.doesNotMatch(html, /src=["']\.\.\/assets\/logo\.svg["']/);
  assert.doesNotMatch(js, /#logo.*display\s*=\s*["']none["']/);
  assert.doesNotMatch(js, /addEventListener\(["']error["'][\s\S]*this\.style\.display\s*=\s*["']none["']/);
  assert.ok(main.includes("path.join(app.getAppPath(), 'assets', 'logo.svg')") || main.includes('logo.svg'));
  assert.equal(pkg.build.linux.icon, 'assets/logo.svg');
  assert.equal(pkg.build.icon, 'assets/logo.svg');
  assert.ok(pkg.build.files.includes('assets/**'));
});
```

Also assert `width`/`height` on `#logo`. And assert no `dashboard-art` removal. And assert no extra `<img ... src=...logo...>` duplicate. Exact implementation may simplify `logoPath()`; test should match behavior not exact string. Reviewer should verify `logoPath()` prefers `logo.svg`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/ui-branding-attendance.test.mjs`
Expected: FAIL because `assets/logo.svg` is missing and `src` is wrong / logo hides on error.

- [ ] **Step 3: Restore canonical logo + fix references**

- Copy `pacific_atlantic_school_management_logo.svg` → `assets/logo.svg` (restores staged/unstaged deleted path; uses supplied company logo, no invented art).
- `renderer.html`: `src="../../assets/logo.svg"`, `width="40" height="40"`, `alt=""`, keep `id="logo" class="logo"`.
- Remove `renderer.js` `#logo` error-hide listener.
- `main.mjs` `logoPath()`: first check `path.join(app.getAppPath(), 'assets', 'logo.svg')`, then existing candidates.
- `package.json`: `build.linux.icon = "assets/logo.svg"`, `build.icon = "assets/logo.svg"`. Keep `build.files` including `assets/**`.
- `.logo`: `object-fit: contain`, no hide; contrast padding/background; no layout shift.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/ui-branding-attendance.test.mjs`
Expected: PASS for canonical logo test.

- [ ] **Step 5: Commit**

```bash
git add app/electron/renderer.html app/electron/renderer.js app/electron/main.mjs app/electron/style.css package.json assets/logo.svg tests/ui-branding-attendance.test.mjs
git commit -m "fix: restore canonical app logo"
```

### Task 2: Attendance present/not-present contrast

**Files:**
- Modify: `app/electron/renderer.html`
- Modify: `app/electron/renderer.js`
- Modify: `app/electron/style.css`
- Modify: `tests/ui-branding-attendance.test.mjs`
- Modify (verify no change needed): `app/electron/main.mjs` attendance handlers

**Interfaces:**
- Consumes: `window.sms.setAttendanceMode({ staff_id, on })`; `window.sms.takeClassAttendance({ class_id, status: 'present' })`; `attModeOn`.
- Produces: `#attendanceModeToggle` `aria-pressed`, `.attendance-mode-toggle`, `.on`; `#attendanceModeState` `.attendance-mode-state`; per-class `.take-attendance-btn` copy `Mark all present`. No signature changes.

- [ ] **Step 1: Write failing test**

Append:

```js
test('attendance present state is visible, contrasting, keyboard accessible, and not color-only', () => {
  const html = read('app/electron/renderer.html');
  const js = read('app/electron/renderer.js');
  const css = read('app/electron/style.css');
  assert.match(html, /<button[^>]+id=["']attendanceModeToggle["'][^>]+aria-pressed=["']false["']/);
  assert.match(html, /class=["'][^"']*attendance-mode-toggle[^"']*["']/);
  assert.match(html, /id=["']attendanceModeState["']/);
  assert.ok(js.includes('setAttribute(\'aria-pressed\'') || js.includes('setAttribute("aria-pressed"'));
  assert.ok(js.includes('Mark all present'));
  assert.ok(css.includes('.attendance-mode-toggle.on') || css.includes('#attendanceModeToggle.on'));
  assert.ok(css.includes('forced-colors'));
  assert.ok(css.includes('Present') || css.includes('Not present') || js.includes('Not present'));
  assert.ok(css.includes('min-height: 44px') || css.includes('min-height:44px'));
  assert.ok(css.includes('prefers-reduced-motion'));
  assert.ok(css.includes(':focus-visible'));
  assert.doesNotMatch(css, /\.attendance-mode button\.attendance-mode-toggle\.on\s*\{[^}]*background:\s*#2e9e5b/);
});
```

Also test `.take-attendance-btn` min-height 44px and `Mark all present`, and `window.sms.setAttendanceMode` + `takeClassAttendance` still called with same args. And test no `class_id` grade changes. And test no `Present`/`Absent` color-only: text remains `Present` / `Not present`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/ui-branding-attendance.test.mjs`
Expected: FAIL on `aria-pressed`, matching CSS, `forced-colors`, `Mark all present`.

- [ ] **Step 3: Implement renderer/CSS-only changes**

- `renderer.html` `#attendanceModeToggle`: `type="button"`, `class="attendance-mode-toggle"`, `aria-pressed="false"`.
- `renderer.html` `#attendanceModeState`: `class="attendance-mode-state"`.
- `renderer.js` `setAttendanceMode(on)`: keep `window.sms.setAttendanceMode({ staff_id: sid, on })`; set `attModeOn`; update `attendanceModeState` `Present`/`Not present`; `attModeToggle.classList.toggle('on', attModeOn)`; `attModeToggle.setAttribute('aria-pressed', String(attModeOn))`. Do not change `attModeOn` data flow.
- `renderClassAttendance()`: per-class `<button type="button" class="take-attendance-btn" data-class-id="...">Mark all present — <name> (<n> students)</button>`; keep `window.sms.takeClassAttendance({ class_id, status: 'present' })`. No absent per-class.
- `style.css`: match `.attendance-mode-toggle`, `.attendance-mode-state`, `.on`, `#attendanceModeState`; non-gradient `.take-attendance-btn`; high-contrast `.on` vs off; `min-height:44px`; `border`; `forced-colors`; reduced-motion; focus-visible. Present/Not present text remains.
- Don’t change `sms-types.mjs` `ATTENDANCE_STATUSES`; don’t change `main.mjs` attendance logic.

- [ ] **Step 4: Run tests + full suite**

Run: `node --test tests/ui-branding-attendance.test.mjs`
Expected: PASS
Run: `node --test tests/*.test.mjs`
Expected: `pass 291+`, `fail 0` (new tests increase count; no regressions).

- [ ] **Step 5: Commit**

```bash
git add app/electron/renderer.html app/electron/renderer.js app/electron/style.css tests/ui-branding-attendance.test.mjs
git commit -m "fix: clarify attendance state contrast"
```

### Task 3: Runtime verification + packaged app + website non-regression

**Files:** no source changes unless verification fails.
**Interfaces:** `SMOKE=1`, `npm run dist`, existing packaged binary, website `python3 -m http.server`.

- [ ] **Step 1: Rebuild packaged app**

Run: `npm run dist`
Expected: exit 0; `release/...AppImage`; `release/linux-unpacked/pacific-atlantic-school-management-system`.
Check packaged `assets/logo.svg` exists in output; no remote content.

- [ ] **Step 2: Packaged smoke incl. logo**

Run: `SMOKE=1 release/linux-unpacked/pacific-atlantic-school-management-system --no-sandbox`
Expected: `SMOKE_RENDERED`; no `SMOKE_ERROR`; `#logo.complete && naturalWidth > 0`; app title correct; `dashboardImg` still present. If smoke output doesn’t include logo fields, run a one-off Electron `executeJavaScript` check or extend smoke output in `main.mjs` only after test.
Run source app too if packaged output differs: `SMOKE=1 npx electron . --no-sandbox`.

- [ ] **Step 3: Full test suite**

Run: `node --test tests/*.test.mjs`
Expected: `fail 0`.

- [ ] **Step 4: Desktop launcher re-check**

Run packaged smoke through `gio launch "/home/anthony/Desktop/Pacific Atlantic School Management System.desktop"` with `SMOKE=1`. Expected no `Could not find the program`; `SMOKE_RENDERED`.
Do not edit Desktop launcher unless smoke shows regression.

- [ ] **Step 5: Website non-regression**

Only if website touched (not in this plan): `python3 -m http.server 8080 --directory website`; check console + visible result. Per Anti-Error Rule.

- [ ] **Step 6: Commit verification-only fixes if any**

No commit needed if no changes.

---

## Self-Review

**Spec coverage:** canonical logo (`assets/logo.svg`, renderer `../../`, `logoPath`, package icon/files, no hide) → Task 1. Present/not-present contrast (`aria-pressed`, `.on`, `forced-colors`, 44px, text, no color-only) → Task 2. Per-class mark-all-present copy → Task 2. Data/security/no-Pedalion/no-other-product → Global Constraints. Runtime + packaged + Desktop + tests → Task 3. Dashboard art preserved → Task 1/2. `logo only` interpreted as one brand logo, not removing functional images.
**Step scan:** every step has one checkable result; TDD red→green. No TBD. No extra features.
**Type consistency:** `window.sms.setAttendanceMode({ staff_id, on })`, `window.sms.takeClassAttendance({ class_id, status: 'present' })`, `attModeOn`, `.on`, `aria-pressed`, `Present`/`Not present`, `Mark all present` match current code/plan. No new function names conflict.
**Review Focus:** five listed + tests in owning tasks.
**Proportion:** small change; plan shorter than implementation + tests; no transcript.

**Execution method not supplied:** choose **Native** or **Subagent-driven**. Recommend **Native** for this small two-task UI change; use `superpowers:executing-plans` if Native. **Subagent-driven** is more thorough for review if preferred.
