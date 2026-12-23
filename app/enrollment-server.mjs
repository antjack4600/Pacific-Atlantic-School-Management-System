#!/usr/bin/env node
// Pacific Atlantic School Management System — local enrollment server.
//
// Development/demo server for the website enrollment page. It stores data in a
// local JSON file (mode 600, password hashes only) and never touches production.
//
//   node app/enrollment-server.mjs [--port 8787] [--data enrollment-local.json] [--cors http://127.0.0.1:8123]
//   node app/enrollment-server.mjs --emulator [--auth-emulator 127.0.0.1:9099]
//
// With --emulator the school account and every generated person account are
// also created in the Firebase Auth emulator so the website login works locally.
// Then point the website at it (website/enroll-config.js + auth-config.js):
//   window.PASMS_ENROLL_ENDPOINT = 'http://127.0.0.1:8787/v1/schools/enroll';
//   window.PASMS_AUTH_URL = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
//   window.PASMS_AUTH_API_KEY = 'fake-api-key';

import http from 'node:http';
import * as nodeCrypto from 'node:crypto';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createFirestoreStore } from './firestore-store.mjs';
import { enrollSchool, createFileStore } from './school-enrollment-service.mjs';
import { importStaffCsv } from './onboarding-service.mjs';
import { configureCrypto } from './school-accounts.mjs';
import { schoolLoginEmail } from './school-auth.mjs';
import { createEnrollmentHandler, ENROLL_PATH } from './enrollment-http.mjs';
configureCrypto(nodeCrypto); // Node entry injects crypto; the modules stay browser-safe.

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };

const port = Number(opt('--port', process.env.PORT || 8787));
const dataPath = opt('--data', process.env.PASMS_ENROLL_DATA || 'enrollment-local.json');
const isProd = process.env.NODE_ENV === 'production';
// In production the browser origin must be explicit: no wildcard CORS.
const corsOrigin = opt('--cors', process.env.PASMS_ENROLL_CORS || (isProd ? '' : '*'));
const useEmulator = args.includes('--emulator') || process.env.PASMS_ENROLL_EMULATOR === '1';

let auth = null;
let adminApp = null;
if (useEmulator) {
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= opt('--auth-emulator', '127.0.0.1:9099');
  adminApp = initializeApp({ projectId: opt('--project', 'pacific-atlantic-sms') });
  auth = getAuth(adminApp);
} else {
  // Production mode: a service account enables real idToken verification and
  // account creation. Without one the server only stores enrollment requests.
  // The key comes from a chmod-600 file or, on hosts without a disk, from
  // PASMS_SERVICE_ACCOUNT_JSON (never printed, never committed).
  const serviceAccountPath = opt('--service-account', process.env.PASMS_SERVICE_ACCOUNT || '');
  const serviceAccountJson = process.env.PASMS_SERVICE_ACCOUNT_JSON || '';
  if (serviceAccountPath || serviceAccountJson) {
    const sa = serviceAccountJson ? JSON.parse(serviceAccountJson) : JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    adminApp = initializeApp({ credential: cert(sa), projectId: sa.project_id || opt('--project', 'pacific-atlantic-sms') });
    auth = getAuth(adminApp);
  }
}

// Store: a local JSON file by default; Firestore on hosts without a persistent
// disk (PASMS_STORE=firestore, needs the service account).
const storeKind = opt('--store', process.env.PASMS_STORE || 'file');
let store;
if (storeKind === 'firestore') {
  if (!adminApp) { console.error('PASMS_STORE=firestore needs a service account (PASMS_SERVICE_ACCOUNT_JSON or --service-account)'); process.exit(1); }
  store = createFirestoreStore({ db: getFirestore(adminApp) });
} else {
  store = createFileStore(dataPath);
}

async function ensureLoginUser(username, password, uid, email = '') {
  if (!auth) return;
  // A school account may use its real contact email (so Firebase can send a
  // verification mail); everyone else keeps the synthetic username address.
  const loginEmail = email ? String(email).trim().toLowerCase() : schoolLoginEmail(username);
  try {
    // same uid as the stored account so the id token resolves to the PASMS profile
    await auth.createUser({ uid, email: loginEmail, password, displayName: username });
  } catch (e) {
    if (e?.code !== 'auth/email-already-exists') throw e;
    // Never silently bind a person to another account's login.
    const existing = await auth.getUserByEmail(loginEmail);
    if (existing.uid !== uid) throw new Error(`conflict: auth email ${loginEmail} already belongs to another user`);
  }
}

const service = async (payload) => {
  const out = await enrollSchool(payload, { store });
  await ensureLoginUser(out.school_username, payload.account.password, out.school_user_id, payload?.account?.email);
  for (const c of out.credentials) await ensureLoginUser(c.username, c.password, c.user_id);
  return out;
};

// Staff onboarding writes real accounts too; create their Auth logins in the same server.
const onboardingService = async (payload) => {
  const out = await importStaffCsv(payload);
  for (const c of out.credentials) await ensureLoginUser(c.username, c.password, c.user_id);
  return out;
};

// Signs the HttpOnly session cookie. Set PASMS_SESSION_SECRET in production;
// without it a random secret is used and sessions end when the server restarts.
const sessionSecret = process.env.PASMS_SESSION_SECRET || randomBytes(32).toString('hex');
if (!process.env.PASMS_SESSION_SECRET) console.log('warning: PASMS_SESSION_SECRET not set; sessions end when the server restarts');

const server = http.createServer(createEnrollmentHandler({
  service, corsOrigin, store, auth, onboardingService, sessionSecret,
  rateLimit: { windowMs: Number(process.env.PASMS_ENROLL_RATE_WINDOW_MS || 60000), max: Number(process.env.PASMS_ENROLL_RATE_MAX || 30) },
  enrollmentSecret: process.env.PASMS_ENROLLMENT_SECRET || '',
}));
if (!process.env.PASMS_ENROLLMENT_SECRET) {
  if (isProd && process.env.PASMS_ENROLL_PUBLIC !== '1') {
    console.error('PASMS_ENROLLMENT_SECRET is required in production (or set PASMS_ENROLL_PUBLIC=1 for the public website enrollment, which then relies on rate limiting + exact CORS)');
    process.exit(1);
  }
  console.log('warning: PASMS_ENROLLMENT_SECRET not set; the public enrollment endpoint relies on rate limiting only');
}
if (isProd && (!corsOrigin || corsOrigin === '*')) {
  console.error('PASMS_ENROLL_CORS must be one exact website origin in production (wildcard refused)');
  process.exit(1);
}

const host = process.env.HOST || '127.0.0.1'; // containers set HOST=0.0.0.0
server.listen(port, host, () => {
  console.log(`PASMS enrollment server: http://${host}:${port}${ENROLL_PATH}`);
  console.log(`data file: ${dataPath} (local only; no production writes)`);
  if (useEmulator) console.log(`auth emulator: ${process.env.FIREBASE_AUTH_EMULATOR_HOST}`);
});
