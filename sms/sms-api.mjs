// SMS callable API (Task 3): server-authoritative wrapper over sms-store.
//
// Resolves the caller's identity + role from the Task-2 /users identity store
// (with /parents fallback for parent-role callers), never trusting
// client-supplied role claims. Exposes `submitGrade` / `getGrades` callables.
// Unauthenticated calls -> SmsError('unauthenticated'); unresolvable/unknown
// role -> SmsError('permission-denied').

import { createGradeStore, SmsError } from './sms-store.mjs';
import { isValidRole } from './sms-types.mjs';
import { can } from '../app/roles.mjs';
import { scrubFinance } from '../app/finance-export.mjs';

const USERS_COLLECTION = 'users';
const PARENTS_COLLECTION = 'parents';

export { SmsError };

/**
 * @param {{ db: object, now?: () => string }} options Firestore-compatible db + injectable clock
 * @returns {{ submitGrade: Function, getGrades: Function }}
 */
export function createSmsApi(options = {}) {
 const opts = options || {};
 const db = opts.db;
 if (!db || typeof db.collection !== 'function') {
 throw new TypeError('createSmsApi requires a Firestore-compatible db');
 }
 const store = createGradeStore({ db, now: opts.now });

 async function resolveActor(ctx) {
 const uid = ctx && ctx.auth && typeof ctx.auth.uid === 'string' && ctx.auth.uid.length > 0
 ? ctx.auth.uid
 : null;
 if (!uid) throw new SmsError('unauthenticated', 'authentication required');

 // Role from the /users identity store (Task 2); never client-supplied.
 const userSnap = await db.collection(USERS_COLLECTION).doc(uid).get();
 if (userSnap.exists) {
 const role = (userSnap.data() || {}).role;
 if (isValidRole(role)) return { uid, role };
 }

 // Parent fallback: a /parents/{uid} doc implies the parent role.
 const parentSnap = await db.collection(PARENTS_COLLECTION).doc(uid).get();
 if (parentSnap.exists) return { uid, role: 'parent' };

 throw new SmsError('permission-denied', 'caller role could not be resolved');
 }

 return {
 /** Callable: teacher (or admin; staff == admin/teacher in Task-2 roles) submit a grade -> gradebook persistence. */
 async submitGrade(data, ctx) {
 const actor = await resolveActor(ctx);
 if (!can(actor, 'grade.submit', { type: 'grade' })) throw new SmsError('permission-denied', 'server-side role check failed');
 return scrubFinance(await store.submitGrade(data, actor));
 },
 /** Callable: read grades scoped to caller role. */
 async getGrades(filters, ctx) {
 const actor = await resolveActor(ctx);
 if (!can(actor, 'grade.read', { type: 'grade' })) throw new SmsError('permission-denied', 'server-side role check failed');
 return scrubFinance(await store.getGrades(filters || {}, actor));
 },
 };
}
