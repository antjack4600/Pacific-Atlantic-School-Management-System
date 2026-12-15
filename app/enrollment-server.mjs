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
import fs from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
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
const corsOrigin = opt('--cors', process.env.PASMS_ENROLL_CORS || '*');
const useEmulator = args.includes('--emulator') || process.env.PASMS_ENROLL_EMULATOR === '1';

let auth = null;
if (useEmulator) {
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= opt('--auth-emulator', '127.0.0.1:9099');
  const app = initializeApp({ projectId: opt('--project', 'pacific-atlantic-sms') });
  auth = getAuth(app);
} else {
  // Production mode: a service account enables real idToken verification and
  // account creation. Without one the server only stores enrollment requests.
  const serviceAccountPath = opt('--service-account', process.env.PASMS_SERVICE_ACCOUNT || '');
  if (serviceAccountPath) {
    const sa = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    const app = initializeApp({ credential: cert(sa), projectId: sa.project_id || opt('--project', 'pacific-atlantic-sms') });
    auth = getAuth(app);
  }
}

const store = createFileStore(dataPath);

async function ensureLoginUser(username, password, uid) {
  if (!auth) return;
  try {
    // same uid as the stored account so the id token resolves to the PASMS profile
    await auth.createUser({ uid, email: schoolLoginEmail(username), password, displayName: username });
  } catch (e) {
    if (e?.code !== 'auth/email-already-exists') throw e;
  }
}

const service = async (payload) => {
  const out = await enrollSchool(payload, { store });
  await ensureLoginUser(out.school_username, payload.account.password, out.school_user_id);
  for (const c of out.credentials) await ensureLoginUser(c.username, c.password, c.user_id);
  return out;
};

// Staff onboarding writes real accounts too; create their Auth logins in the same server.
const onboardingService = async (payload) => {
  const out = await importStaffCsv(payload);
  for (const c of out.credentials) await ensureLoginUser(c.username, c.password, c.user_id);
  return out;
};

const server = http.createServer(createEnrollmentHandler({ service, corsOrigin, store, auth, onboardingService }));

server.listen(port, '127.0.0.1', () => {
  console.log(`PASMS enrollment server: http://127.0.0.1:${port}${ENROLL_PATH}`);
  console.log(`data file: ${dataPath} (local only; no production writes)`);
  if (useEmulator) console.log(`auth emulator: ${process.env.FIREBASE_AUTH_EMULATOR_HOST}`);
});
