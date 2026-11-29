// Firebase trusted backend (server-only). NOT Pedalion; SEPARATE Firebase project required.
// firebase-admin **v14** API. Service account read from a chmod-600 PATH; NEVER printed; never in repo.
// Server-side role resolution; verified ID token; /grades server-only via Admin SDK.
// NO Blaze required: runs in MY OWN trusted server process (not Firebase Cloud Functions).
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { readFileSync } from 'node:fs';
import { createGradeStore } from '../sms/sms-store.mjs';
import { isValidRole } from '../sms/sms-types.mjs';

const APP_NAME = 'Pacific Atlantic School Management System';

/**
 * Initialize firebase-admin (v14) for a SEPARATE Firebase project.
 * @param {{ serviceAccountPath: string, projectId: string }} opts
 *   serviceAccountPath: path to a chmod-600 service-account JSON (never printed)
 *   projectId: separate Firebase project id (NOT pedalion-edtech; not Pedalion)
 * @returns admin app; use `getFirestore(app)` + `getAuth(app)`.
 */
export function initFirebaseAdmin({ serviceAccountPath, projectId } = {}) {
  if (!serviceAccountPath) throw new Error('serviceAccountPath required (chmod-600 file; never printed)');
  if (!projectId) throw new Error('projectId required (separate Firebase project; not Pedalion)');
  const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf8')); // never logged
  if (getApps().length === 0) {
    initializeApp({ credential: cert(serviceAccount), projectId });
  }
  return getApps()[0];
}

/**
 * Resolve a TRUSTED actor from a server-verified Firebase ID token.
 * Uid from verified token, NEVER client-supplied; role server-side from /users.
 * @returns {Promise<{uid:string, role:string}>}
 */
export async function resolveTrustedActor(adminApp, idToken, db) {
  if (!idToken || typeof idToken !== 'string') throw new Error('unauthenticated');
  const auth = typeof adminApp?.verifyIdToken === 'function'
    ? adminApp
    : (typeof adminApp?.auth === 'function' ? adminApp.auth() : getAuth(adminApp)); // v14 getAuth; tolerate test doubles
  const decoded = await auth.verifyIdToken(idToken); // throws on invalid/expired
  const uid = decoded?.uid;
  if (!uid) throw new Error('unauthenticated');
  const snap = await db.collection('users').doc(uid).get();
  const role = snap.exists ? (snap.data() || {}).role : null;
  if (!isValidRole(role)) throw new Error('permission-denied');
  return { uid, role };
}

/**
 * Create a trusted SMS API. /grades writes server-only (Admin SDK bypasses rules;
 * client rules deny grade writes — firestore.server-only.rules). Reuses sms-store.
 * @param {{ adminApp: object, db: object, now?: () => string }} opts
 */
export function createTrustedSmsApi({ adminApp, db, now = () => new Date().toISOString() } = {}) {
  if (!adminApp) throw new Error('adminApp required');
  if (!db || typeof db.collection !== 'function') throw new Error('db required');
  const store = createGradeStore({ db, now });

  return {
    appName: APP_NAME,
    async submitGrade(data, idToken) {
      const actor = await resolveTrustedActor(adminApp, idToken, db); // verified; not client-supplied
      return store.submitGrade(data, actor);
    },
    async getGrades(filters, idToken) {
      const actor = await resolveTrustedActor(adminApp, idToken, db);
      return store.getGrades(filters || {}, actor);
    },
  };
}
