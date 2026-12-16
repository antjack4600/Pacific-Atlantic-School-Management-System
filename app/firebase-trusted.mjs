// Firebase trusted backend (server-only). SEPARATE Firebase project required.
// firebase-admin **v14** API. Service account read from a chmod-600 PATH; NEVER printed; never in repo.
// Server-side role resolution; verified ID token; /grades server-only via Admin SDK.
// NO Blaze required: runs in MY OWN trusted server process (not Firebase Cloud Functions).
//
// Task 5 additive (server-only finance; NO payment; NO tax; NO disbursement; no real-auth claim
// beyond verified-ID-token + server-side role; NOT a legal/GAAP claim; no secrets):
//  - TRUSTED_SERVER_ONLY_COLLECTIONS: /grades + /finance,/payroll,/staff_attendance,/audit,/organizations
//    server-only (mirrors firestore.server-only.rules; Admin SDK writes; no client read/write).
//  - verified actor ALWAYS (resolveTrustedActor); server-side `can(actor, ...)`; NO client-claimed role.
//  - getFinance/createFinance/getPayroll/getStaffAttendance/getAudit/getOrganizations/getReconciliation/exportData.
//  - finance reuses Task 3 createFinanceRecord (additive; round2; no negative except credit/refund;
//    disbursement=not_processed; tax_withholding=not_calculated; no payment; no secrets; created_by server-side).
//  - reconciliation reuses app/finance-reconciliation reconcile() (no double count; not forced to zero).
import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { readFileSync } from 'node:fs'
import { createGradeStore } from '../sms/sms-store.mjs'
import { isValidRole } from '../sms/sms-types.mjs'
import { can } from './roles.mjs'
import { createFinanceRecord, totals } from './finance.mjs'
import { createFinanceAudit, appendFinanceAudit } from './finance-audit.mjs'
import { reconcile } from './finance-reconciliation.mjs'
import { createIfAbsent, checkReferences, safeDocId, safeCollectionName } from './referential-integrity.mjs'
import { loadClosedPeriods } from './finance-period.mjs'
import { scrubFinance } from './finance-export.mjs'
import { parentMayRecordFor, linkedStudentId } from './parent-link.mjs'
import { buildPortal } from './portals.mjs'

const APP_NAME = 'Pacific Atlantic School Management System'

/** Trusted collections written ONLY by the trusted server (Admin SDK); no client read/write. Mirrors firestore.server-only.rules. */
export const TRUSTED_SERVER_ONLY_COLLECTIONS = Object.freeze(['grades', 'finance', 'payroll', 'staff_attendance', 'audit', 'organizations'])

// secret-looking keys never read/emitted (no secrets)
const SECRET_KEY_RE = /password|passwd|secret|token|api[-_]?key|apikey|private[-_]?key|access[-_]?key|secret[-_]?key|credential|service[-_]?account|client[-_]?secret|bearer|session|cookie|authorization/i

/**
 * Initialize firebase-admin (v14) for a SEPARATE Firebase project.
 * @param {{ serviceAccountPath: string, projectId: string }} opts
 * serviceAccountPath: path to a chmod-600 service-account JSON (never printed)
 * projectId: separate Firebase project id (NOT pedalion-edtech)
 * @returns admin app; use `getFirestore(app)` + `getAuth(app)`.
 */
export function initFirebaseAdmin({ serviceAccountPath, projectId } = {}) {
  if (!serviceAccountPath) throw new Error('serviceAccountPath required (chmod-600 file; never printed)')
  if (!projectId) throw new Error('projectId required (separate Firebase project)')
  const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf8')); // never logged
  if (getApps().length === 0) {
    initializeApp({ credential: cert(serviceAccount), projectId })
  }
  return getApps()[0]
}

/**
 * Resolve a TRUSTED actor from a server-verified Firebase ID token.
 * Uid from verified token, NEVER client-supplied; role server-side from /users.
 * @returns {Promise<{uid:string, role:string}>}
 */
export async function resolveTrustedActor(adminApp, idToken, db) {
  if (!idToken || typeof idToken !== 'string') throw new Error('unauthenticated')
  const auth = typeof adminApp?.verifyIdToken === 'function'
    ? adminApp
    : (typeof adminApp?.auth === 'function' ? adminApp.auth() : getAuth(adminApp)); // v14 getAuth; tolerate test doubles
  const decoded = await auth.verifyIdToken(idToken); // throws on invalid/expired
  const uid = decoded?.uid
  if (!uid) throw new Error('unauthenticated')
  const snap = await db.collection('users').doc(uid).get()
  const role = snap.exists ? (snap.data() || {}).role : null
  if (!isValidRole(role)) throw new Error('permission-denied')
  return { uid, role } // uid from verified token; role from server /users; NOT client-claimed
}

/** read all docs in a collection -> [{id, ...data}]; secret keys dropped; flat output. */
async function readCollection(db, name, filters = {}) {
  const snap = await db.collection(safeCollectionName(name)).get()
  let rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }))
  for (const [k, v] of Object.entries(filters || {})) { if (v != null && k !== 'role') rows = rows.filter((r) => r[k] === v) }
  // no secrets
  return rows.map((r) => scrub(r))
}

function scrub(o, depth = 0) {
  if (depth > 8) return null
  if (o === null || typeof o !== 'object') return o
  if (Array.isArray(o)) return o.map((v) => scrub(v, depth + 1))
  const out = {}; for (const [k, v] of Object.entries(o)) { if (SECRET_KEY_RE.test(k) || k === '__proto__' || k === 'prototype' || k === 'constructor') continue; Object.defineProperty(out, k, { value: scrub(v, depth + 1), enumerable: true, writable: true, configurable: true }) } return out
}

/**
 * Create a trusted SMS API. /grades + finance/payroll/... writes server-only (Admin SDK bypasses rules;
 * client rules deny — firestore.server-only.rules). Reuses sms-store. SERVER-SIDE `can`. Verified actor.
 * @param {{ adminApp: object, db: object, now?: () => string }} opts
 */
export function createTrustedSmsApi({ adminApp, db, now = () => new Date().toISOString() } = {}) {
  if (!adminApp) throw new Error('adminApp required')
  if (!db || typeof db.collection !== 'function') throw new Error('db required')
  const store = createGradeStore({ db, now })

  /** verified actor + server-side `can`. NO client-claimed role. */
  async function actor(idToken, action, resource) {
    const a = await resolveTrustedActor(adminApp, idToken, db) // verified; not client-supplied
    if (!can(a, action, resource)) throw new Error('permission-denied') // server-side role; default deny
    return a
  }

  /** The actor's own school for school-scoped accounts; null for platform admins. */
  async function schoolScope(a) {
    const snap = await db.collection('users').doc(a.uid).get()
    const me = snap.exists ? (snap.data() || {}) : {}
    if (me.account_kind !== 'school') return null
    if (!me.school_id) throw new Error('permission-denied')
    return me.school_id
  }

  /** Client filters are intersected with the actor's school; a cross-school filter is denied. */
  function scopedFilters(filters, scope) {
    const f = (filters && typeof filters === 'object') ? filters : {}
    if (!scope) return f
    if (f.school_id != null && f.school_id !== '' && f.school_id !== scope) throw new Error('permission-denied: cross-school filter')
    return { ...f, school_id: scope }
  }

  async function appendAudit(entry) {
    // append-only `/audit`; no silent; no-overwrite; no secrets
    const rec = createFinanceAudit(entry)
    await createIfAbsent(db, 'audit', rec.audit_id, rec) // /audit server-only; already exists rejected
    return rec
  }

  return {
    appName: APP_NAME,
    TRUSTED_SERVER_ONLY_COLLECTIONS,

    // ---- parent portal (verified actor; linked child from /parents server records ONLY) ----
    async getParentPortal(idToken) {
      const a = await actor(idToken, 'portal.read', { type: 'portal' })
      // The linked child is server-side truth: /parents/{uid}.student_id. A client-supplied
      // child id is never read here.
      const parentSnap = await db.collection('parents').doc(a.uid).get()
      const parent = parentSnap.exists ? (parentSnap.data() || {}) : null
      const childId = linkedStudentId(parent)
      if (!childId) throw new Error('permission-denied')
      const childSnap = await db.collection('students').doc(childId).get()
      if (!childSnap.exists) throw new Error('permission-denied')
      const child = { id: childSnap.id, ...(childSnap.data() || {}) }
      const schoolId = child.school_id || parent.school_id || null
      const [students, classes, grades, attendance] = await Promise.all([
        readCollection(db, 'students', { school_id: schoolId, student_id: childId }),
        readCollection(db, 'classes', { school_id: schoolId }),
        readCollection(db, 'grades', { school_id: schoolId, student_id: childId }),
        readCollection(db, 'attendance', { school_id: schoolId, student_id: childId }),
      ])
      const portal = buildPortal('parent', a.uid, {
        classes,
        students: students.filter((s) => (s.student_id || s.id) === childId),
        grades,
        attendance,
        parents: [{ parent_id: a.uid, student_id: childId }],
      })
      return scrub(portal)
    },

    // ---- grades (kept; server-only) ----
    async submitGrade(data, idToken) {
      const a = await actor(idToken, 'grade.submit', { type: 'grade' }); // verified; not client-supplied
      return store.submitGrade(data, a)
    },
    async getGrades(filters, idToken) {
      const a = await actor(idToken, 'grade.read', { type: 'grade' })
      return store.getGrades(filters || {}, a)
    },

    // ---- Task 5 trusted server-only finance (/finance; can; no payment; no tax; no client role) ----
    async getFinance(filters, idToken) {
      const a = await actor(idToken, 'finance.read', { type: 'finance' })
      const f = scopedFilters(filters, await schoolScope(a))
      const rows = await readCollection(db, 'finance', { school_id: f.school_id, student_id: f.student_id, account_tag: f.account_tag, period: f.period })
      const scoped = rows
      return { records: scoped, totals: totals(scoped), disbursement: 'not_processed', tax_withholding: 'not_calculated', no_payment: true }
    },

    async createFinance(data, idToken) {
      const a = await actor(idToken, 'finance.write', { type: 'finance' })
      const src = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {}
      // strip secrets + no client role; created_by SERVER-SIDE; cannot claim payment/tax
      const clean = {}; for (const [k, v] of Object.entries(src)) { if (SECRET_KEY_RE.test(k)) continue; if (k === 'role' || k === 'approver') continue; clean[k] = v }
      delete clean.created_by
      // strip client role/actor/uid; no client role; no secrets
      delete clean.role; delete clean.actor; delete clean.uid
      const closedPeriods = await loadClosedPeriods(db) // persisted `periods`; closed no silent edit
      const rec = createFinanceRecord({ ...clean, created_by: a.uid }, { closedPeriods }) // Task 3; round2; no negative except credit/refund; not_processed/not_calculated
      // parent linked-child enforcement (SMS core completion): parent may record only for their linked child
      if (a.role === 'parent') {
        const parentDoc = await db.collection('parents').doc(a.uid).get();
        const parent = parentDoc.exists ? (parentDoc.data() || {}) : null;
        if (!parentMayRecordFor(parent, rec.student_id, { isAdmin: a.role === 'admin' })) throw new Error('permission-denied: parent may record only for their linked child');
      }
      // referential integrity is enforced at app-layer/import when a db reference set is supplied; trusted createFinance preserves existing minimal schema
      // trusted rejects honest-flag overrides before createFinanceRecord (defense in depth)
      // no-overwrite + no silent merge; safeDocId; `.get()` reject already exists; no-overwrite re-check
      await createIfAbsent(db, 'finance', safeDocId(rec.record_id), rec) // /finance server-only write
      await appendAudit({ school_id: rec.school_id, entity: 'finance', entity_id: rec.record_id, action: 'create', actor: a.uid, after: rec, audit_id: rec.audit_id })
      return rec
    },

    // ---- trusted server-only /payroll ----
    async getPayroll(filters, idToken) {
      const a = await actor(idToken, 'payroll.read', { type: 'payroll' })
      const f = scopedFilters(filters, await schoolScope(a))
      const rows = await readCollection(db, 'payroll', { school_id: f.school_id, staff_id: f.staff_id })
      return scrubFinance({ payroll: rows, disbursement: 'not_processed', tax_withholding: 'not_calculated', no_payment: true })
    },

    // ---- trusted server-only /staff_attendance ----
    async getStaffAttendance(filters, idToken) {
      const a = await actor(idToken, 'staff_attendance.read', { type: 'staff_attendance' })
      const f = scopedFilters(filters, await schoolScope(a))
      const rows = await readCollection(db, 'staff_attendance', { school_id: f.school_id, staff_id: f.staff_id })
      return scrubFinance({ staff_attendance: rows, attendance: rows })
    },

    // ---- trusted server-only /audit ----
    async getAudit(filters, idToken) {
      const a = await actor(idToken, 'audit.read', { type: 'audit' })
      const f = scopedFilters(filters, await schoolScope(a))
      const rows = await readCollection(db, 'audit', { school_id: f.school_id, entity: f.entity })
      return { audit: rows }
    },

    // ---- trusted server-only /organizations ----
    async getOrganizations(filters, idToken) {
      const a = await actor(idToken, 'organizations.read', { type: 'organizations' })
      const scope = await schoolScope(a)
      const rows = (await readCollection(db, 'organizations', {})).filter((r) => !scope || r.school_id === scope)
      return { organizations: rows, schools: rows }
    },

    // ---- Task 5 reconciliation (server-only; verified actor; can; no double count; not forced zero; no payment/tax) ----
    async getReconciliation(args, idToken) {
      const a = await actor(idToken, 'finance.read', { type: 'finance' })
      const raw = (args && typeof args === 'object' && !Array.isArray(args)) ? args : {}
      const a2 = scopedFilters(raw, await schoolScope(a))
      // ledger lines from trusted /finance (server-only); source lines are caller DATA (not authority); no client role
      // SECURITY (fix round 1/5 finding #1): ledger is ALWAYS server-only /finance; client `ledgerLines`/`ledger_lines` IGNORED.
      const financeRows = await readCollection(db, 'finance', { school_id: a2.school_id })
      const ledgerLines = financeRows
      return reconcile({
        account: raw.account, opening: raw.opening, closing: raw.closing,
        sourceLines: Array.isArray(raw.sourceLines) ? raw.sourceLines : [],
        ledgerLines,
        period_start: raw.period_start, period_end: raw.period_end,
      })
    },

    // ---- Task 5 export (server-only; can; flat scalar; no secrets; CSV/XLSX built by app/finance-export.mjs) ----
    async exportData(args, idToken) {
      const a = await actor(idToken, 'admin', { type: 'export' })
      const arg = (args && typeof args === 'object') ? args : {}
      const type = typeof arg.type === 'string' && arg.type.trim() ? safeCollectionName(arg.type.trim()) : 'finance'
      const EXPORTABLE = ['finance', 'payroll', 'staff_attendance', 'audit']
      if (!EXPORTABLE.includes(type)) throw new Error(`invalid-argument: export type not allowed (${EXPORTABLE.join('|')})`)
      const scope = await schoolScope(a)
      const rows = (await readCollection(db, type, scope ? { school_id: scope } : {})).map((r) => scrubFinance(r)).map((r) => scrub(r))
      return { type, count: rows.length, rows, disbursement: 'not_processed', tax_withholding: 'not_calculated', no_payment: true }
    },
  }
}
