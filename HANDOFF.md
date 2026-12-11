# Handoff — Pacific Atlantic School Management System

**For a new session (Codex / ChatGPT / OpenCode).** Everything needed to pick up. **No secrets are in this document.** Dated 2026-12-02. 

---

## 1. Objective + what's being built

**Project name:** **Pacific Atlantic School Management System**. **PASMS is the focus point of the ecosystem**; canonical hierarchy **PASMS → Pedalion → Skorz → Class Glasses** (PASMS then Pedalion then Skorz then Class Glasses). PASMS = **system of record + matching + scoring + grading authority**. **Pedalion, Skorz, Class Glasses are standalone components**; can run alone + local-first; PASMS linked operation uses shared contracts + shared IDs. Separate repo; other repo edits require permission.

**Goal:** a **complete, sellable School Management System** app for schools, as an **Electron desktop app** + **mobile** + **separate website**, on **free tier**, **local-first**, **secure**, with an **optional trusted backend**; PASMS first + ecosystem matching + scoring + matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching `answer`, matching `answer`, matching `answer`, matching `answer`, matching output + matching + matching output.

**Core (implemented + verified):** 
- **Roster** (students/classes/teachers), **attendance** (present/absent/tardy/leave), 
- **grading + gradebook** with a **single American grading authority**: **fail <70; C 70–79; B 80–89; A 90–100; round to 1dp before band; passed = rounded ≥70; letter/level; no grade path bypasses; caller-supplied letter/passed/level IGNORED + re-derived + re-validated; ruled Phase-1 shape; NO `class_id`.** 
- **Teacher / student / parent portals** (role-scoped read-only; teacher/admin can grade), 
- **parent communication + teacher↔teacher messaging**, 
- **finance** (per-student charges/payments; totals; **no payment processing**), 
- **PAYROLL / accounting** (`app/payroll.mjs`: calculate pay salary/hourly + overtime + allowances/deductions + gross/net; **pay stubs**; staff see own; CSV; **NO disbursement; NO tax; NOT a payment processor; NO legal guarantee**), 
- **parent records tuition payment** (`recordTuitionPayment`; records `payment`; **no real payment; NOT verifying parent role + linked-child yet**), 
- **XLSX + CSV gradebook export**, 
- **DATA MIGRATION: import CSV/XLSX + export** on **every tab** (roster/classes/teachers/attendance/grades/subjects/messages/finance; `Points Scored`+`Points Given` → score; **modeled on `Bhone Tayza.xlsx`, NOT copying its `Grading Scales`**; academic-only; my American scale), 
- **Generate Report Card** (`app/report-card.mjs`: **accumulative term score**; per-subject + overall; **ACADEMIC SCORES ONLY; no attendance/integrity/understanding**; in Grades + Gradebook; CSV). 
- **Trusted Firebase backend scaffold** + separate Firebase project setup; **`/grades` server-only**; **`verifyIdToken` + role + server-only VERIFIED end-to-end on live free Spark**. 

**Requirements/style notes:** detailed comments; WCAG accessibility; no secrets; no payment; preserve standalone + PASMS-linked operation; don't edit Pedalion + Skorz + ClassGlasses repos without permission; **no claiming full completion**; **not** `taste-skill GATE:PASS`.

## 2. The app (centerpiece) — locations + what to run

**Local project:** `/home/anthony/Desktop/Pacific Atlantic School Management System/`. 

**GitHub repo:** `https://github.com/antjack4600/Pacific-Atlantic-School-Management-System` (private; `main`; **no secrets**). 

**Desktop app (Electron v45 + electron-builder):** 
- source `app/electron/` (`main.mjs`, `preload.cjs`, `renderer.html`, `renderer.js`, `style.css`); `app/local-firestore.mjs`; `app/*.mjs`. 
- **packaged:** `release/...AppImage` + `release/linux-unpacked/pacific-atlantic-school-management-system`; 
- **clickable:** `~/Desktop/Pacific Atlantic School Management System.desktop`. 
- **launch:** `cd .../Pacific Atlantic School Management System && npx electron . --no-sandbox`, OR packaged binary, OR `npm run dist`. 
- **smoke (no secrets):** `SMOKE=1 npx electron . --no-sandbox`, or packaged binary with `SMOKE=1`. 

**Tests:** `cd ... && node --test tests/*.test.mjs` → **103/103** (+ rebuild `npm run dist` + smoke). 

**App name:** `Pacific Atlantic School Management System`; appId `com.pacificatlantic.sms`. 

## 3. Website (separate) 

`website/` (`index.html`, `style.css`, `site.js`, `features`, `signup`, `login`, `profile`, `contact`, `downloads`, `app.html`; my logo). Local serve `python3 -m http.server 8080 --directory website`. **No Pedalion.** Verified render + `copy-lint`. 

## 4. Mobile 

**Capacitor** (`com.pacificatlantic.sms`, `web-dir=web`); `web/` + `web/sms-shim.mjs` + vendor; **native Android `app-debug.apk` built**; `npx cap sync`; Android SDK `/home/anthony/Android`; Java 21; not runtime-verified; iOS not built. 

## 5. SMS backend code (reusable) 

`sms/grading.mjs`, `sms/sms-types.mjs`, `sms/sms-store.mjs`, `sms/sms-api.mjs`. `app/firebase-trusted.mjs`, `app/data-import.mjs`, `app/report-card.mjs`, `app/payroll.mjs`, `app/finance.mjs`, `app/messaging.mjs`, `app/portals.mjs`, `app/gradebook-export.mjs`, `app/local-firestore.mjs`. `firestore.rules`, `firestore.server-only.rules`. 

## 6. Firebase (separate, FREE Spark; NOT Pedalion) 

- **Project:** `pacific-atlantic-sms`; production Firestore (`asia-southeast3`); **Firestore API**; **Auth Email/Password + Google**; **server-only rules deployed**; admin `/users/<UID>` `role:'admin'` + `/admins/<UID>`. 
- **Admin UID:** `DzuHFtH55uVA6r57pCkSXTJnw273`. 
- **`/grades` server-only + grading + `verifyIdToken` + role verified** on live. `createTrustedSmsApi` + `initFirebaseAdmin` (`firebase-admin` **v14**); `resolveTrustedActor`. 
- **NO Blaze; NO payment; NOT connected to `pedalion-edtech`.** `pedalion-edtech` safety guard intact. 
- Verify scripts: `scripts/verify-live-token.mjs`, `scripts/verify-emulator.mjs`, `scripts/setup-firebase.sh`. 
- **NOTE:** `FIREBASE_WEB_API_KEY` + service-account key + `.odt` secrets exist but **must NOT be printed/read into memory**; they're not in this handoff. 

## 7. Secrets policy (HARD — don't override)

**Never print, echo, copy-out, store, or remember a secret.** Keys/tokens/passwords/service-accounts stay in **files**, `chmod 600`, **outside repo**, **not git-tracked**, **never in chat/notes/memory/logs/commits**. Don't extract from browser. No payment without explicit confirmation. 

**Known secure secret locations (paths only, not values):** 
- service account: `~/.secrets/pacific-atlantic-sms/firebase-service-account.json` (`chmod 600`, dir `chmod 700`), 
- secrets home `~/.secrets/`, app `.env.local`, `~/.config/opencode/api_keys.json`, `~/.config/opencode/opencode.json`, `.secrets/`. 
**There was a one-time leaked Firebase Web API key incident; scrubbed git history; recommend rotation; `Web API Key.odt` / `Web Push certificates.odt` / `User UID\nToken Firebase.odt` in project root are untracked + gitignored `.odt`.** 

## 8. Obsidian vault 

**`/home/anthony/Documents/AnthonyVault/`.** (My book notes live in `~/.config/opencode/BOOK_NOTES_CODING_BOOKS.md` + `~/Desktop/ASEAN News Feed App/session-artifacts/...`; `05-Reference/Repo Catalogue.md`.) **Project-level rule in `~/.config/opencode/AGENTS.md`.** 

## 9. claude-mem 

**`~/.claude-mem/`** (`claude-mem.db`, `chroma`, `backups`, `deliverables`, ...). **Work state** `list="pacific-atlantic-sms-2026-11-29"`. **MCP:** `tools["claude-mem"]` (`work_state_write`, `work_state_read`, `save_memory`, `search`, `timeline`, `get_observations`...). **Don't save secrets.** 

## 10. context-mode 

**MCP `context-mode`.** `tools["context-mode"].ctx_execute`, `ctx_batch`, `ctx_search`, `ctx_doctor`, `ctx_stats`, `ctx_upgrade`, `ctx_insight`, `ctx_purge`, `ctx_index`. **Use `ctx_execute` for big output; `ctx_search` to recall; `ctx_batch`; `ctx_doctor`.** Skills `ctx-doctor`, `ctx-stats`, `ctx-upgrade`. 

## 11. Skills (all installed + used) 

**Roots:** `~/.config/opencode/skills` (**35**), `~/.agents/skills` (**105**), `~/.opencode/skills` (**4** `mattpocock-skills`…`superpowers`…), repo-local `<repo>/logo-design-skill`, `<repo>/logo-generator-skill`, + `.claude/skills`. Invoke `skill` bare name. 

**Key used:** `superpowers` (brainstorming, test-driven-development, subagent-driven-development, verification-before-completion, using-superpowers, writing-plans, executing-plans, finishing-a-development-branch, requesting-code-review, receiving-code-review, systematic-debugging, using-git-worktrees...), `modern-web-guidance`, `web-design-guidelines`, `webapp-testing`, `taste-skill`, `responsive-design`, `accessible-animation`, `website-orchestrator`, `design-review`, `ponytail*`, `wizard`, `opencode`, `research`, `pdf`, `security-review`, `application-security-testing`, `browser-skill`, `here-now`, `hyperframes*`, `video*`, `diagram-design`, `logo-design`, `shadcn`, `nextjs-app-router-patterns`, `clerk-nextjs-patterns`, `chrome-extensions`, `obsidian-*`, `knap`, `report`, `pr`. 

**Reference:** `taste-skill` full `gate.mjs` not passed; honest. 

## 12. Book / textbook knowledge base 

`~/Desktop/Coding and Math Books/` (reference only; **read notes first; don't re-read Done/Skimmed**); notes `~/.config/opencode/BOOK_NOTES_CODING_BOOKS.md` + project copy **synced**; `BOOK_NOTES...`. Relevant school reference `Bhone Tayza.xlsx`. 

## 13. Current state + known honest limits

**Saved + committed + pushed.** `SESSION_CONTEXT.md`, `README.md`, `docs/`. **103/103; packaged smoke.** 

**NOT claimed:** full taste gate; pixel viewing (current model; VL `opencode/nemotron-3.5-super-vl-free` if you want); **no real payment processing** (no disbursement/tax/legal); **parent-role + linked-child not yet enforced**; **trusted backend not wired into app data flows** (local-first + verified scaffold); native iOS; no legal review; **no "Pedalion"**. 

**MCP note:** Windsor `deselect_accounts`, `get_connector_*`, `execute_action`, etc. available; **no payment/finance write without explicit confirmation + not connected to this project.** 

---

## 14. Ready-to-paste prompt for Codex / ChatGPT / new session

```
You are picking up the Pacific Atlantic School Management System project.

1. Read HANDOFF.md in /home/anthony/Desktop/Pacific Atlantic School Management System + SESSION_CONTEXT.md + README.md.
2. Obsidian vault: /home/anthony/Documents/AnthonyVault. claude-mem: ~/.claude-mem (list pacific-atlantic-sms-2026-11-29). context-mode MCP. 
3. Skills roots: ~/.config/opencode/skills, ~/.agents/skills, ~/.opencode/skills, repo-local; invoke skills as needed; canonical hierarchy PASMS → Pedalion → Skorz → Class Glasses; reference PASMS + matching + scoring + matching output in Pedalion + Skorz + ClassGlasses changes.
4. Project repo: `/home/anthony/Documents/Pacific Atlantic School Management System` (GitHub `antjack4600/Pacific-Atlantic-School-Management-System`, no secrets).
5. Run: `cd "/home/anthony/Documents/Pacific Atlantic School Management System" && npm test ; npm run dist ; SMOKE=1 npx electron . --no-sandbox`; website via `python3 -m http.server`.
6. Security: NEVER print/store secrets; keys chmod600 outside repo; no payment without confirmation; Firebase separate `pacific-atlantic-sms`; `/grades` server-only; verifyIdToken; single American grading authority `gradeFromPercent`; PASMS first + matching + scoring + matching output + matching `worksheets`, matching `version`, matching `key_version`, matching `external_ref_id`, matching `worksheet_id`, matching rendered + printed + key + sheet + QR + per-page + per-question output; no invented + no other replacement.
7. Continue from my goals + saved state.
```

---

**No secrets in this handoff.**
