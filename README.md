# Pacific Atlantic School Management System (PASMS)

<p align="center">
  <img src="https://raw.githubusercontent.com/antjack4600/Pacific-Atlantic-School-Management-System/main/pacific_atlantic_school_management_logo.svg" width="150" alt="PASMS logo"/>
</p>

<p align="center">
  <a href="https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/releases"><img src="https://img.shields.io/github/v/release/antjack4600/Pacific-Atlantic-School-Management-System?include_prereleases&label=Latest%20release&style=for-the-badge&logo=github" alt="Latest release"/></a>
  <a href="https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/commits/main"><img src="https://img.shields.io/github/commit-activity/m/antjack4600/Pacific-Atlantic-School-Management-System?label=Commits&style=for-the-badge&logo=git" alt="Commits"/></a>
  <a href="https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/stargazers"><img src="https://img.shields.io/github/stars/antjack4600/Pacific-Atlantic-School-Management-System?style=for-the-badge&logo=github" alt="Stars"/></a>
  <a href="https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/network/members"><img src="https://img.shields.io/github/forks/antjack4600/Pacific-Atlantic-School-Management-System?style=for-the-badge&logo=git" alt="Forks"/></a>
  <a href="https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/issues"><img src="https://img.shields.io/github/issues/antjack4600/Pacific-Atlantic-School-Management-System?style=for-the-badge" alt="Issues"/></a>
</p>

---

## What is PASMS?

[](#what-is-pasms)

**PASMS (Pacific Atlantic School Management System)** is a **local-first school management system** for desktop (Linux, Windows, macOS). It is the **system of record + grading authority** for schools: it holds students, classes, subjects, grades, attendance, and accounts, and runs the single official American grading scale (A / B / C / fail).

PASMS is **#1 in the PASMS ecosystem** — the main app and focus point. Pedalion, Skorz, and Class Glasses are standalone components that integrate with PASMS but each work on their own.

### Who is it for?
- **Schools** that need a desktop student information / management system (SMS) they fully control
- **Teachers** who want to record grades, take attendance, and manage rosters locally
- **Administrators** who need per-class scoping, role-based access, and school onboarding

It runs standalone with no cloud account required. PASMS-linked operation (shared account, shared IDs) is optional.

<p align="center">
  <img src="https://raw.githubusercontent.com/antjack4600/Pacific-Atlantic-School-Management-System/main/docs/smoke-01-pasms-open.png" width="700" alt="PASMS desktop app screenshot"/>
  <br/><em>PASMS desktop app (Electron)</em>
</p>

---

## 🚀 Main features

[](#-main-features)

- 🏫 **School management:** students, classes, subjects, attendance, and grades in one desktop app
- 📊 **Single grading authority:** A 90–100, B 80–89, C 70–79, fail <70; rounded to 1 decimal before band; `passed` = rounded ≥ 70
- 🔐 **Role-based access:** admin / teacher / student / parent; server-side authorization, never client-claimed
- 📈 **Analytics:** cohort average, student percentile (0–100), attendance aggregate, staffing ratio
- 📋 **Attendance:** staff manual toggle, teacher class check-all, per-student manual mark, student self-mark, QR scan
- 🏫 **Onboarding:** create schools, teachers, staff, students, classes, and parents (additive schema, no cross-school leak)
- 💰 **Finance (approach A):** charges, payments, credits, refunds; period open/closed guards; reconciliation; CSV/XLSX export with secret scrubbing (not GAAP, not payment processing)
- 💻 **Cross-platform:** Electron desktop app for Linux, Windows, macOS; package with `electron-builder`

### Integrity & safety (honest limits)
- **No overwrite / no silent edits:** imports and writes are additive where specified; closed period no silent edit; no-overwrite audit trail for finance actions.
- **Server-side authorization:** `can` enforced server-side; no client-claimed role.
- **No secrets in repo:** no passwords/tokens/PII committed; secret fields scrubbed from exports.
- **Not GAAP / not payment processing:** finance is approach-A record keeping only.

---

## 📥 Download & install

[](#-download--install)

Builds are produced by `electron-builder` and published to GitHub Releases.

| Platform | Download |
|----------|----------|
| Linux | [AppImage](https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/releases/latest) · [deb](https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/releases/latest) · [rpm](https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/releases/latest) |
| Windows | [Setup](https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/releases/latest) · [portable](https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/releases/latest) |
| macOS | [DMG](https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/releases/latest) |

Or run from source:

```bash
# Clone
git clone https://github.com/antjack4600/Pacific-Atlantic-School-Management-System.git
cd Pacific-Atlantic-School-Management-System

# Install dependencies
npm install

# Run the Electron desktop app
npm start

# Run the test suite
npm test

# Package for distribution
npm run dist
```

> Node.js LTS + npm required. `node_modules/` is not committed — install locally.

---

## ⚙️ How PASMS works

[](#-how-pasms-works)

PASMS is organized around a single grading authority (`sms/grading.mjs`) — no grade path bypasses it. Data lives in Firestore-shaped collections (`/users`, `/classes`, `/subjects`, `/attendance`, `/grades`) with validators and server-side authorization (`can`). Writes to `/grades` are server-only in production.

When linked to the wider ecosystem, PASMS exchanges data with Pedalion, Skorz, and Class Glasses using shared, PASMS-compatible contracts and one PASMS account. Each component remains standalone-capable.

---

## 🏫 PASMS ecosystem

[](#-pasms-ecosystem)

**Hierarchy (owner-confirmed):** **PASMS → Pedalion → Skorz → Class Glasses**

| # | App | Role |
|---|-----|------|
| **1** | **[PASMS]** (this repo) | **Main app / focus point / system of record** — students, classes, grades, accounts |
| 2 | **[Pedalion](https://github.com/antjack4600/Pedalion)** | Curriculum, worksheets, rubrics, assignments (#2 in ecosystem) |
| 3 | **[Skorz](https://github.com/antjack4600/Skorz)** | Grading, answer capture, worksheet loading |
| 4 | **[Class Glasses](https://github.com/antjack4600/ClassGlasses)** | Analytics and visualization |

**Rules:** PASMS is the focus point. All apps are standalone components of PASMS — each works alone and integrates when PASMS data is provided. Data exchanged with PASMS uses the `PASMS-HANDOFF` comment convention.

---

## 📖 Docs & guides

- [`AGENTS.md`](AGENTS.md) — project conventions and ecosystem rules
- [`docs/ecosystem-hierarchy.md`](docs/ecosystem-hierarchy.md) — PASMS ecosystem hierarchy
- [`docs/deployment.md`](docs/deployment.md) — deployment notes
- [`docs/firestore.rules`](firestore.rules) — standalone SMS Firestore rules
- [`docs/LEGAL_AND_FERPA_DISCLAIMER_DRAFT.md`](docs/LEGAL_AND_FERPA_DISCLAIMER_DRAFT.md) — legal/FERPA draft (for owner/legal review)

---

## 🙏 Support & contact

- **Issues & feature requests:** [open an issue](https://github.com/antjack4600/Pacific-Atlantic-School-Management-System/issues)
- **Owner:** Anthony Jackson (antjack4600) — [AntJack4600@gmail.com](mailto:AntJack4600@gmail.com)
- **Star this repo** if you find it useful ⭐
- **CashApp:** [$AnthonyJacksonLA](https://cash.app/$AnthonyJacksonLA)

---

<p align="center">
  Built with ❤️ by Anthony Jackson · PASMS ecosystem: <b>PASMS → Pedalion → Skorz → Class Glasses</b>
</p>
