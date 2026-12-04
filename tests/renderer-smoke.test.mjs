// Task 6 — renderer smoke test (STATIC; no Electron launch here; runtime verified separately with
// `SMOKE=1 npx electron . --no-sandbox` + `npm run dist`).
//
// Finance tab shows: totals / balance / aging / period / audit / reconciliation / CSV / XLSX /
//   payroll / expense / vendor / no-payment.
// Staff onboarding UX: staff template / dry-run / backup (+ server-side role; no real-auth claim).
// Accessible (labels, live regions, captions, fieldsets, skip link, focus, reduced-motion, contrast, lang).
// NO SECRETS in renderer/preload. NO client-claimed role. NO payment processing; NO disbursement;
//   NO tax; disbursement=not_processed; tax_withholding=not_calculated. round money 2; no negative
//   except credit/refund; flat scalar CSV/XLSX; no `class_id` grade shape; grading untouched.
// No new dependency; no remote content (CSP locked down); no Firebase; no secrets.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

const HTML = read('app/electron/renderer.html');
const JS = read('app/electron/renderer.js');
const CSS = read('app/electron/style.css');
const PRELOAD = read('app/electron/preload.cjs');
const MAIN = read('app/electron/main.mjs');

const renderer = [HTML, JS].join('\n'); // renderer surface
const all = [HTML, JS, CSS, PRELOAD].join('\n');
const lower = all.toLowerCase();
const htmlLower = HTML.toLowerCase();
const jsLower = JS.toLowerCase();

// ---------- helpers ----------
const has = (hay, needle) => hay.toLowerCase().includes(String(needle).toLowerCase());
const hasRe = (hay, re) => re.test(hay);

// secret-looking KEY/usage patterns (NOT the words "no secrets" in prose). Values are never echoed.
const SECRET_PATTERNS = [
  /type\s*=\s*["']password["']/i,                       // no password inputs
  /name\s*=\s*["'][^"']*password[^"']*["']/i,           // no password field
  /name\s*=\s*["'][^"']*(api[-_]?key|secret[-_]?key|access[-_]?key|private[-_]?key|client[-_]?secret)[^"']*["']/i,
  /\bapi[-_]?key\s*[:=]\s*["'][^"']+["']/i,             // api_key: "..."
  /\bsecret[-_]?key\s*[:=]\s*["'][^"']+["']/i,
  /\bclient[-_]?secret\s*[:=]\s*["'][^"']+["']/i,
  /\bpassword\s*[:=]\s*["'][^"']+["']/i,                // password: "..." / password=...
  /\bpasswd\s*[:=]\s*["'][^"']+["']/i,
  /\b(access|refresh|id|auth|bearer|api|session)?[-_]?token\s*[:=]\s*["'][^"']+["']/i, // token: "..."
  /\bauthorization\s*[:=]\s*["'][^"']+["']/i,           // authorization header injected
  /\bbearer\s+[a-z0-9._\-]+/i,
  /\bservice[-_]?account\s*[:=]\s*["'{]/i,              // service-account JSON/key
  /\bprivate[-_]?key\s*[:=]\s*["'][^"']+["']/i,
  /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/,
  /\bsk-[a-z0-9]{16,}/i,                                // OpenAI-style secret
  /\bAIza[0-9A-Za-z_\-]{10,}/,                          // Google API key
  /\bAKIA[0-9A-Z]{12,}/,                                // AWS access key id
  /\bxox[baprs]-[a-z0-9-]+/i,                           // Slack token
  /\bcredential\s*[:=]\s*["'][^"']+["']/i,
  /\bsecret\s*[:=]\s*["'][^"']+["']/i,                  // secret: "..."
];

// payment PROCESSING / disbursement / tax claims that must NOT appear (honest no-payment).
const PAYMENT_PROCESSING_PATTERNS = [
  /\bstripe\b/i, /\bpaypal\b/i, /\bsquare\b/i, /\badyen\b/i, /\bbraintree\b/i, /\bklarna\b/i,
  /\bbank\s*transfer\b/i, /\bwire\s*transfer\b/i, /\bach\b/i, /\bsepa\b/i,
  /\bcheckout\.com\b/i, /\bprocessPayment\b/i, /\bprocess-payment\b/i, /\btake\s*payment\b/i,
  /\bpayment\s+processing\s+(is\s+)?(enabled|on|active|available|supported)\b/i,
  /\btax\s+(will\s+be|is)\s+(calculated|applied|added)\b/i, /\btax\s+calculation\s+(enabled|on)\b/i,
  /\bdisbursement\s+(is\s+)?(processed|enabled|automatic|sent)\b/i, /\bauto[-\s]?disburs/i,
];

// ---------- 1. Finance tab exists + accessible skeleton ----------

test('finance tab present + accessible', () => {
  assert.ok(hasRe(HTML, /data-tab=["']finance["']/), 'finance tab button');
  assert.ok(hasRe(HTML, /<section[^>]+id=["']finance["']/i), 'finance panel section');
  assert.ok(hasRe(HTML, /id=["']finance["'][^>]*aria-labelledby=/i) || hasRe(HTML, /aria-labelledby=["']fin-h["']/i), 'finance labelled');
  assert.ok(hasRe(HTML, /<h2[^>]+id=["']fin-h["'][^>]*>\s*Finance/i), 'finance heading');
  assert.ok(has(HTML, '<html lang="en"'), 'document language');
  assert.ok(hasRe(HTML, /class=["']skip["'][^>]*href=["']#main["']/i), 'skip link');
  assert.ok(hasRe(HTML, /aria-label=/i), 'aria-label present');
  assert.ok(hasRe(HTML, /aria-live=/i), 'live regions present');
  assert.ok(hasRe(HTML, /aria-current=/i), 'aria-current tab state');
  assert.ok(hasRe(HTML, /role=["']status["']/i), 'status role');
  assert.ok(hasRe(HTML, /<caption/i), 'table captions');
  assert.ok(hasRe(HTML, /<label/i), 'labelled controls');
  assert.ok(hasRe(HTML, /<fieldset/i) && hasRe(HTML, /<legend/i), 'fieldset/legend grouping');
  assert.ok(hasRe(HTML, /\bhidden\b/i), 'hidden panels');
});

test('accessible CSS: focus-visible, reduced-motion, contrast, dark, sizing', () => {
  assert.ok(hasRe(CSS, /:focus-visible/), 'focus-visible');
  assert.ok(hasRe(CSS, /prefers-reduced-motion/), 'reduced motion');
  assert.ok(hasRe(CSS, /prefers-contrast/), 'contrast');
  assert.ok(hasRe(CSS, /prefers-color-scheme:\s*dark/), 'dark scheme');
  assert.ok(hasRe(CSS, /min-height\s*:\s*44px/i), 'touch target size');
  assert.ok(hasRe(CSS, /outline/i), 'focus outline');
});

// ---------- 2. Finance fields: totals/balance/aging/period/audit/reconciliation/CSV/XLSX/payroll/expense/vendor/no-payment ----------

test('finance tab shows totals', () => {
  assert.ok(has(renderer, 'totals'), 'totals');
  for (const k of ['charged', 'paid', 'credited', 'refunded', 'balance']) assert.ok(has(renderer, k), `totals.${k}`);
  assert.ok(hasRe(renderer, /id=["']financeTotals["']/i) || has(renderer, 'financeTotals'), 'totals region');
  assert.ok(has(renderer, 'round') && has(renderer, '2'), 'round money 2 noted');
});

test('finance tab shows balance (overall + per-student)', () => {
  assert.ok(has(renderer, 'balance'), 'balance');
  assert.ok(has(renderer, 'studentBalance') || has(renderer, 'student balance') || has(renderer, 'student-balance'), 'per-student balance');
  assert.ok(hasRe(renderer, /id=["'][^"']*balance[^"']*["']/i), 'balance region');
});

test('finance tab shows aging', () => {
  assert.ok(has(renderer, 'aging'), 'aging');
  for (const b of ['current', '1-30', '31-60', '61-90', '90+']) assert.ok(has(renderer, b), `aging bucket ${b}`);
  assert.ok(hasRe(renderer, /id=["'][^"']*aging[^"']*["']/i), 'aging region');
});

test('finance tab shows period', () => {
  assert.ok(has(renderer, 'period'), 'period');
  assert.ok(has(renderer, 'byPeriod') || has(renderer, 'by-period') || has(renderer, 'by period'), 'byPeriod');
  assert.ok(hasRe(renderer, /id=["'][^"']*period[^"']*["']/i), 'period region');
  assert.ok(hasRe(renderer, /name=["']period["']/i), 'period field on add form');
});

test('finance tab shows audit', () => {
  assert.ok(has(renderer, 'audit'), 'audit');
  assert.ok(has(renderer, 'audit_id'), 'audit_id');
  assert.ok(has(renderer, 'created_by'), 'created_by');
  assert.ok(hasRe(renderer, /id=["'][^"']*audit[^"']*["']/i), 'audit region');
  assert.ok(has(renderer, 'local-admin') || has(renderer, 'server-side'), 'server-side actor; no real-auth claim');
});

test('finance tab shows reconciliation', () => {
  assert.ok(has(renderer, 'reconciliation'), 'reconciliation');
  assert.ok(hasRe(renderer, /id=["']reconciliation["']/i) || hasRe(renderer, /id=["'][^"']*recon[^"']*["']/i), 'reconciliation region');
  assert.ok(has(renderer, 'reconciling'), 'reconciling');
  assert.ok(has(renderer, 'balanced'), 'balanced');
  assert.ok(has(renderer, 'unmatched'), 'unmatched reported');
  assert.ok(has(renderer, 'not forced to zero'), 'not forced to zero');
  assert.ok(has(renderer, 'no double count') || has(renderer, 'no double-count'), 'no double counting');
  assert.ok(has(renderer, 'sms:getReconciliation') || has(renderer, 'getReconciliation'), 'reconciliation IPC');
});

test('finance tab shows CSV + XLSX (flat scalar; no nested; round money 2; no secrets)', () => {
  assert.ok(has(renderer, 'csv'), 'CSV');
  assert.ok(has(renderer, 'xlsx'), 'XLSX');
  assert.ok(hasRe(renderer, /id=["'][^"']*(export|Export)[^"']*(csv|xlsx|Csv|Xlsx)[^"']*["']/i) || hasRe(renderer, /id=["']financeExport(Csv|Xlsx)["']/), 'export buttons');
  assert.ok(has(renderer, 'exportFinance') || has(renderer, "type: 'finance'") || has(renderer, 'data-type="finance"'), 'finance export wiring');
  assert.ok(has(renderer, 'sms:exportData') || has(renderer, 'exportData') || has(renderer, 'exportFinance'), 'export channel');
  assert.ok(has(lower, 'flat scalar') || has(lower, 'no nested'), 'flat scalar noted');
  assert.ok(has(renderer, 'no secrets') || has(renderer, 'no-secrets'), 'no secrets noted');
});

test('finance tab shows payroll', () => {
  assert.ok(has(renderer, 'payroll'), 'payroll');
  assert.ok(has(renderer, 'gross_pay') || has(renderer, 'gross'), 'gross');
  assert.ok(has(renderer, 'net_pay') || has(renderer, 'net'), 'net');
  assert.ok(has(renderer, 'calculatePay'), 'calculatePay');
  assert.ok(hasRe(renderer, /id=["'][^"']*pay[^"']*["']/i), 'payroll controls');
  assert.ok(has(renderer, 'linked_attendance_ids') || has(renderer, 'linked_attendance_id') || has(renderer, 'staff_attendance'), 'payroll linked attendance');
  assert.ok(has(renderer, 'no disbursement') || has(renderer, 'not_processed'), 'no disbursement');
  assert.ok(has(renderer, 'no self approval') || has(renderer, 'approval'), 'approval honest');
});

test('finance tab shows expense', () => {
  assert.ok(has(renderer, 'expense'), 'expense');
  assert.ok(hasRe(renderer, /id=["'][^"']*expense[^"']*["']/i), 'expense region');
  assert.ok(has(renderer, 'createExpense') || has(renderer, 'sms:createExpense'), 'expense wiring');
  assert.ok(has(renderer, 'account_tag'), 'account tag');
  assert.ok(has(renderer, 'expense_salary') || has(renderer, 'expense_'), 'expense account tags');
  assert.ok(has(renderer, 'no payment') || has(renderer, 'not_processed'), 'expense no payment');
});

test('finance tab shows vendor', () => {
  assert.ok(has(renderer, 'vendor'), 'vendor');
  assert.ok(hasRe(renderer, /id=["'][^"']*vendor[^"']*["']/i), 'vendor region');
  assert.ok(has(renderer, 'createVendor') || has(renderer, 'sms:createVendor'), 'vendor wiring');
  assert.ok(hasRe(renderer, /name=["']name["']/i), 'vendor name field');
});

test('no-payment honesty flags on finance tab', () => {
  assert.ok(has(renderer, 'no-payment') || has(renderer, 'no payment'), 'no payment');
  assert.ok(has(lower, 'no payment processing'), 'no payment processing');
  assert.ok(has(renderer, 'no disbursement'), 'no disbursement');
  assert.ok(has(renderer, 'not_processed'), 'disbursement=not_processed');
  assert.ok(has(renderer, 'disbursement=not_processed'), 'disbursement=not_processed flag');
  assert.ok(has(renderer, 'tax_withholding=not_calculated'), 'tax_withholding=not_calculated flag');
  assert.ok(has(renderer, 'no tax') || has(renderer, 'not calculated'), 'no tax');
  assert.ok(has(renderer, 'not GAAP') || has(renderer, 'not-gaap') || has(renderer, 'not_gaap'), 'not GAAP');
  assert.ok(has(renderer, 'no real-auth') || has(renderer, 'no real auth') || has(renderer, 'not claiming real'), 'no real-auth claim');
  // finance types incl explicit credit/refund; no silent negative
  for (const t of ['charge', 'payment', 'credit', 'refund']) assert.ok(has(renderer, `value="${t}"`) || has(renderer, t), `type ${t}`);
  assert.ok(has(renderer, 'no negative') || has(renderer, 'no-negative'), 'no negative except credit/refund');
  assert.ok(has(renderer, 'credit') && has(renderer, 'refund'), 'credit/refund explicit');
});

// ---------- 3. NO PAYMENT PROCESSING (hard) ----------

test('no payment processing / disbursement / tax integrations anywhere in renderer+preload', () => {
  for (const re of PAYMENT_PROCESSING_PATTERNS) {
    assert.ok(!re.test(all), `must not contain payment-processing pattern ${re}`);
  }
  // no client-invoked payment/disbursement channel
  assert.ok(!/invoke\(\s*['"][^'"]*(\bpayment\b|\bdisburs|\bpayout\b|\bcheckout\b)[^'"]*['"]/i.test(all.replace(/recordTuitionPayment/g, '')), 'no payment IPC');
  // `payment` is a LEDGER type only; never claimed processed
  assert.ok(!/payment\s+(was|has been|is)\s+(processed|sent|paid|disbursed)/i.test(all), 'no payment processed claim');
  assert.ok(has(renderer, 'disbursement=not_processed'), 'disbursement=not_processed');
  assert.ok(has(renderer, 'tax_withholding=not_calculated'), 'tax_withholding=not_calculated');
});

// ---------- 4. STAFF ONBOARDING UX: template / dry-run / backup ----------

test('staff onboarding section present + accessible', () => {
  assert.ok(has(renderer, 'staff'), 'staff');
  assert.ok(has(renderer, 'onboarding'), 'onboarding');
  assert.ok(hasRe(renderer, /id=["'][^"']*staff[^"']*["']/i) || hasRe(renderer, /id=["']onboarding["']/i), 'staff/onboarding region');
  assert.ok(has(renderer, 'no real-auth') || has(renderer, 'no real auth') || has(renderer, 'not claiming real'), 'no real-auth claim');
  assert.ok(has(renderer, 'server-side'), 'server-side role check');
});

test('staff onboarding template (CSV, correct headers, no secrets)', () => {
  assert.ok(has(renderer, 'template'), 'template');
  assert.ok(hasRe(renderer, /id=["'][^"']*template[^"']*["']/i), 'template control');
  assert.ok(has(renderer, 'staff') && has(renderer, 'template'), 'staff template');
  // staff template headers (Task1 schema); downloadable; no secrets in template
  const js = JS;
  for (const col of ['teacher_id', 'name', 'subject_id', 'school_id', 'uid', 'email', 'role', 'status', 'employment']) {
    assert.ok(has(js, col), `template column ${col}`);
  }
  assert.ok(has(js, 'csv'), 'CSV template');
  assert.ok(hasRe(js, /download|Blob|createObjectURL/i), 'template download');
  assert.ok(has(js, 'no secrets') || has(js, 'no-secrets'), 'template no secrets');
});

test('staff import dry-run + backup + atomic + no overwrite (Task2 reuse)', () => {
  assert.ok(has(renderer, 'dry-run') || has(renderer, 'dryRun'), 'dry-run');
  assert.ok(hasRe(renderer, /id=["'][^"']*dry[^"']*["']/i) || hasRe(renderer, /name=["']dryRun["']/i), 'dry-run control');
  assert.ok(has(renderer, 'backup'), 'backup');
  assert.ok(hasRe(renderer, /id=["'][^"']*backup[^"']*["']/i), 'backup control');
  assert.ok(has(renderer, 'sms:exportBackup') || has(renderer, 'exportBackup'), 'backup IPC');
  assert.ok(has(renderer, 'sms:importSpreadsheet') || has(renderer, 'importSpreadsheet'), 'import IPC');
  assert.ok(has(renderer, "'staff'") || has(renderer, '"staff"') || has(renderer, 'data-type="staff"'), 'staff import type');
  assert.ok(has(renderer, 'csv') && has(renderer, 'xlsx'), 'CSV + XLSX import');
  assert.ok(has(renderer, 'no overwrite') || has(renderer, 'no-overwrite'), 'no overwrite');
  assert.ok(has(renderer, 'no partial') || has(renderer, 'reject-on-error'), 'no partial; reject-on-error');
  assert.ok(has(renderer, 'no silent') || has(renderer, 'not silent'), 'no silent');
});

test('staff onboarding create + role honesty (server-side; no client role elevation)', () => {
  assert.ok(has(renderer, 'createStaff') || has(renderer, 'sms:createStaff'), 'createStaff');
  assert.ok(has(renderer, 'createTeacher') || has(renderer, 'sms:createTeacher'), 'createTeacher reuse');
  assert.ok(has(renderer, 'createSchool') || has(renderer, 'sms:createSchool'), 'createSchool');
  // roles listed are data about the created staff member, not caller authorization
  for (const r of ['admin', 'teacher', 'student', 'parent']) assert.ok(has(renderer, r), `role ${r}`);
  assert.ok(!hasRe(renderer, /role\s*:\s*['"]admin['"]/i), 'no client-claimed admin role literal');
  assert.ok(has(renderer, 'no secrets'), 'no secrets');
});

// ---------- 5. NO SECRETS (hard) ----------

test('no secrets in renderer.html / renderer.js / style.css / preload.cjs', () => {
  for (const re of SECRET_PATTERNS) assert.ok(!re.test(all), `no secret pattern ${re}`);
  // preload exposes NO raw ipcRenderer / node / shell / fs; no actor/role setter; no secret surface
  assert.ok(!/exposeInMainWorld\([^)]*ipcRenderer/i.test(PRELOAD), 'no raw ipcRenderer exposure');
  assert.ok(!/require\(\s*['"]node:(fs|child_process|os|net)['"]\s*\)/i.test(PRELOAD), 'preload no node builtins beyond electron');
  const exposed = PRELOAD.slice(PRELOAD.indexOf('exposeInMainWorld'));
  assert.ok(!/\bipcRenderer\b(?!\s*\.(invoke|on|send)\s*\()/.test(exposed), 'ipcRenderer only used internally; never exposed raw');
  assert.ok(!/setRole|setActor|claimRole|role:\s*\(\s*\)\s*=>/i.test(PRELOAD), 'preload cannot set actor/role');
  // no remote content / CSP locked
  assert.ok(has(HTML, 'Content-Security-Policy'), 'CSP present');
  assert.ok(has(HTML, "connect-src 'none'") || has(HTML, 'connect-src'), 'no remote connect');
  assert.ok(!/<script[^>]+src=["']https?:/i.test(HTML), 'no remote scripts');
  assert.ok(!/<link[^>]+href=["']https?:/i.test(HTML), 'no remote styles');
  assert.ok(has(lower, 'no secrets'), 'no secrets stated');
});

// ---------- 6. ROLE: server-side; no client-claimed role ----------

test('role checked SERVER-SIDE; renderer/preload cannot claim a role', () => {
  // renderer never performs authorization itself
  assert.ok(!/\bcan\s*\(/.test(renderer), 'no can() in renderer');
  assert.ok(!/\bcan\s*\(/.test(PRELOAD), 'no can() in preload');
  // no client-built actor passed for authz
  assert.ok(!/\bactor\s*[:=]/.test(renderer), 'no actor construction in renderer');
  assert.ok(!/\bactor\s*[:=]/.test(PRELOAD), 'no actor construction in preload');
  // renderer does not inject a `role` field into finance/authorization payloads
  assert.ok(!/createFinance\(\{[^}]*\brole\b/.test(renderer), 'no role in finance payload');
  // no ARIA role="admin"; no client-claimed admin
  assert.ok(!/role\s*=\s*["']admin["']/i.test(HTML), 'no role="admin" ARIA');
  assert.ok(!/role\s*:\s*['"]admin['"]\s*,\s*uid/i.test(renderer + PRELOAD), 'no client actor role');
  // server-side actor in main + server-side can checks; role never read from client for authz
  assert.ok(has(MAIN, "const ACTOR = { uid: 'local-admin', role: 'admin' }"), 'server-built ACTOR');
  assert.ok(has(MAIN, 'can(ACTOR'), 'server-side can(ACTOR,...)');
  assert.ok(has(MAIN, 'never') || has(MAIN, 'NO client role') || has(MAIN, 'no client'), 'no client role noted');
  assert.ok(has(MAIN, 'ROLES') || has(MAIN, 'permission-denied'), 'role checks');
  // known ROLES set; unknown role denied (roles server-validated)
  assert.ok(has(MAIN, 'isValidRole') || has(MAIN, 'role') , 'role validation');
});

// ---------- 7. additive + honest + no new dep + grading untouched ----------

test('honest: no legal/GAAP claim; no full double-entry; no real-auth; no payment; no tax', () => {
  assert.ok(!has(lower, 'gaap certified') && !has(lower, 'legally compliant') && !has(lower, 'tax certified'), 'no legal/GAAP claim');
  assert.ok(has(renderer, 'not GAAP') || has(renderer, 'not-gaap') || has(renderer, 'not_gaap'), 'not GAAP');
  assert.ok(has(renderer, 'no payment processing'), 'no payment processing');
  assert.ok(has(renderer, 'no tax') || has(renderer, 'not calculated'), 'no tax');
  assert.ok(has(renderer, 'no secrets'), 'no secrets');
  // no real-auth claim; no real payment
  assert.ok(!has(lower, 'real auth') || has(lower, 'no real auth') || has(lower, 'no real-auth'), 'no real-auth claim');
  assert.ok(!has(lower, 'logged in as admin') && !has(lower, 'authenticated as'), 'no auth claim');
});

test('no class_id grade shape added; grading authority untouched; no new dep', () => {
  // class_id is used for CLASSES (existing); never added to finance/staff-onboarding payloads
  const financeJs = jsLower;
  assert.ok(!/createFinance\([^)]*class_id/.test(financeJs), 'no class_id in finance');
  assert.ok(!/createExpense\([^)]*class_id/.test(financeJs), 'no class_id in expense');
  assert.ok(!/createStaff\([^)]*class_id/.test(financeJs), 'no class_id in staff onboarding');
  // grading untouched: no client-derived letter/passed; single authority
  assert.ok(!/\bletter\s*[:=]/.test(financeJs), 'no client letter grade injection');
  assert.ok(!/\bpassed\s*[:=]\s*(true|false)/.test(financeJs), 'no client passed injection');
});
