// Pacific Atlantic School Management System — finance audit record (approach A; pure).
//
// `createFinanceAudit` -> { audit_id, school_id, entity, entity_id, action, actor, at, before?, after? }.
// (matches docs/superpowers spec `audit`.) audit_id generated. `actor` is a server-side
// string; NO real-auth claim; Electron uses 'local-admin'. NO secrets: secret-looking
// keys are scrubbed from before/after; values never echoed. `school_id` slug (Task 1);
// missing -> ''. `at` ISO. `disbursement=not_processed`; `tax_withholding=not_calculated`.
// NO payment processing; NO tax; NOT GAAP. No `class_id` grade shape. No new dep.
// `audit_id` safeDocId; no `__proto__`; append-only `appendFinanceAudit` no-overwrite /audit.

import { safeDocId, createIfAbsent } from './referential-integrity.mjs';
import { randomHex } from './random-id.mjs';

const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie|authorization/i;

export const AUDIT_ACTIONS = Object.freeze(['create', 'update', 'delete', 'close', 'reopen', 'reconcile', 'import', 'export']);
export const DEFAULT_ACTOR = 'local-admin';

const slugId = (value) => safeDocId(value);

function isScalar(v) { return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'; }

/** Deep clone dropping secret-looking keys. */
function scrub(value, depth = 0) {
 if (depth > 8) return null;
 if (isScalar(value)) return value;
 if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1));
 if (value && typeof value === 'object') {
  const out = {};
  for (const [k, v] of Object.entries(value)) {
   if (SECRET_KEY_RE.test(k)) continue; // never leak secrets
   if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue; // no unsafe prototype keys
   out[k] = scrub(v, depth + 1);
  }
  return out;
 }
 return null;
}

function str(v, def = '') { if (v == null) return def; if (typeof v !== 'string') { if (typeof v === 'number' || typeof v === 'boolean') return String(v); return def; } return v.trim(); }

function newAuditId() { return `audit-${Date.now()}-${randomHex(4)}`; }

/**
 * @param {object} input
 *   audit_id?, school_id?, entity?(='finance'), entity_id?, action?(='create'),
 *   actor?(='local-admin'), at?(ISO), before?, after?
 */
export function createFinanceAudit(input = {}) {
 const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};

 const audit_id = safeDocId(str(own(src, 'audit_id')) || newAuditId());
 const school_id = own(src, 'school_id') == null || String(own(src, 'school_id')).trim() === '' ? '' : safeDocId(own(src, 'school_id'));
 const entity = str(own(src, 'entity'), 'finance') || 'finance';
 const entity_id = str(own(src, 'entity_id')) === '' ? '' : safeDocId(str(own(src, 'entity_id')));
 const action = str(own(src, 'action'), 'create') || 'create';
 const actor = str(own(src, 'actor'), DEFAULT_ACTOR) || DEFAULT_ACTOR;

 let at;
 const atRaw = own(src, 'at');
 if (typeof atRaw === 'string' && atRaw && !Number.isNaN(Date.parse(atRaw))) at = new Date(Date.parse(atRaw)).toISOString();
 else if (atRaw instanceof Date && !Number.isNaN(atRaw.getTime())) at = atRaw.toISOString();
 else at = new Date().toISOString();

 const out = {
  audit_id, school_id, entity, entity_id, action, actor, at,
  // honest flags; no payment/tax/disbursement
  disbursement: 'not_processed',
  tax_withholding: 'not_calculated',
 };

 if (hasOwn(src, 'before')) out.before = src.before === undefined ? null : scrub(src.before);
 if (hasOwn(src, 'after')) out.after = src.after === undefined ? null : scrub(src.after);

 return out;
}

function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function own(o, k) { return hasOwn(o, k) ? o[k] : undefined; }

// keep secret regex available for reuse/tests (no secret leakage)
export const SECRET_KEY_RE_FINANCE_AUDIT = SECRET_KEY_RE;


/** Append-only `/audit` create. `createFinanceAudit`; no-overwrite; no silent; no secrets. */
export async function appendFinanceAudit(db, entry = {}) {
  const rec = createFinanceAudit(entry);
  await createIfAbsent(db, 'audit', rec.audit_id, rec);
  return rec;
}
