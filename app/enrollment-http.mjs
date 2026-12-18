// Pacific Atlantic School Management System — enrollment + school API HTTP handler.
//
// JSON endpoints used by the website:
//   OPTIONS /v1/schools/enroll        -> CORS preflight
//   POST    /v1/schools/enroll        -> enroll a reviewed school request (public)
//   GET     /v1/schools/summary       -> role-scoped school summary (Bearer idToken)
//   POST    /v1/accounts/credentials  -> school account changes a username/password (Bearer idToken)
//
// No framework, no secrets in errors. Dependencies are injected so the handler
// runs against local stores/emulators in development and Firestore/Auth in production.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSchoolSummary, changeAccountCredentials, changeOwnPassword, requestAccountDeletion } from './school-dashboard.mjs';
import { mergeProfile } from './profiles.mjs';
import { addStudent, removeStudent, addClass, validatePedalionAssignmentExport, importPedalionAssignments } from './roster-service.mjs';
import { recordGrade, listGrades } from './gradebook-service.mjs';
import { recordAttendance, listAttendance } from './attendance-service.mjs';
import { getPortal } from './portal-service.mjs';
import { sendMessage, listMessages } from './messaging-service.mjs';
import { recordFinanceEntry, listFinanceEntries } from './finance-service.mjs';
import { recordPayroll, listPayroll } from './payroll-service.mjs';
import { checkInStaff, checkOutStaff, listStaffAttendance } from './staff-attendance-service.mjs';
import { getAnalytics } from './analytics-service.mjs';
import { getReportCard } from './report-card-service.mjs';
import { exportCsv, exportPedalionRoster } from './export-service.mjs';
import { importGradesCsv } from './import-service.mjs';
import { staffTemplate, previewStaffCsv, importStaffCsv } from './onboarding-service.mjs';
import { canManageUsers } from './school-accounts.mjs';
import { EnrollmentError } from './school-enrollment-service.mjs';
import { pickParentLink } from './parent-link.mjs';

export const ENROLL_PATH = '/v1/schools/enroll';
export const SUMMARY_PATH = '/v1/schools/summary';
export const CREDENTIALS_PATH = '/v1/accounts/credentials';
export const OWN_PASSWORD_PATH = '/v1/account/password';
export const DELETION_REQUEST_PATH = '/v1/account/deletion-request';
export const PROFILE_PATH = '/v1/profile';
export const ROSTER_STUDENTS_PATH = '/v1/roster/students';
export const ROSTER_STUDENT_REMOVE_PATH = '/v1/roster/students/remove';
export const ROSTER_CLASSES_PATH = '/v1/roster/classes';
export const GRADEBOOK_PATH = '/v1/gradebook';
export const GRADEBOOK_GRADES_PATH = '/v1/gradebook/grades';
export const ATTENDANCE_PATH = '/v1/attendance';
export const PORTAL_PATH = '/v1/portal';
export const MESSAGES_PATH = '/v1/messages';
export const FINANCE_PATH = '/v1/finance';
export const PAYROLL_PATH = '/v1/payroll';
export const STAFF_ATTENDANCE_PATH = '/v1/staff-attendance';
export const STAFF_CHECK_IN_PATH = '/v1/staff-attendance/check-in';
export const STAFF_CHECK_OUT_PATH = '/v1/staff-attendance/check-out';
export const ANALYTICS_PATH = '/v1/analytics';
export const REPORT_CARD_PATH = '/v1/report-card';
export const EXPORT_PATH = '/v1/export';
export const EXPORT_PEDALION_ROSTER_PATH = '/v1/export/pedalion-roster';
export const IMPORT_GRADES_PATH = '/v1/import/grades';
export const IMPORT_PEDALION_ASSIGNMENTS_PATH = '/v1/import/pedalion-assignments';
export const ONBOARDING_TEMPLATE_PATH = '/v1/onboarding/staff/template';
export const ONBOARDING_PREVIEW_PATH = '/v1/onboarding/staff/preview';
export const ONBOARDING_IMPORT_PATH = '/v1/onboarding/staff';

/** Length-independent constant-time string comparison (fixed-length digests). */
function constantTimeEqual(a, b) {
  const key = new Uint8Array(32); // fixed key: only equalizes lengths, not a secret
  const A = createHmac('sha256', key).update(String(a ?? '')).digest();
  const B = createHmac('sha256', key).update(String(b ?? '')).digest();
  return timingSafeEqual(A, B);
}

export function createEnrollmentHandler({ service, corsOrigin = '*', maxBodyBytes = 1_000_000, store = null, auth = null, rateLimit = null, enrollmentSecret = '', onboardingService = null } = {}) {
  if (typeof service !== 'function') throw new Error('invalid-argument: service function required');
  const buckets = new Map(); // client -> recent request timestamps (sliding window)

  const rateLimited = (req) => {
    if (!rateLimit) return null;
    const key = req.socket?.remoteAddress || 'unknown'; // never trust a client-sent proxy header for the bucket
    const nowMs = Date.now();
    const recent = (buckets.get(key) || []).filter((t) => nowMs - t < rateLimit.windowMs);
    if (recent.length >= rateLimit.max) { buckets.set(key, recent); return Math.max(1, Math.ceil((rateLimit.windowMs - (nowMs - recent[0])) / 1000)); }
    recent.push(nowMs);
    buckets.set(key, recent);
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (!v.some((t) => nowMs - t < rateLimit.windowMs)) buckets.delete(k);
    return null;
  };

  return async function enrollmentHandler(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const allowOrigin = corsOrigin && corsOrigin !== '*' ? corsOrigin : (corsOrigin === '*' ? '*' : '');
    const cors = {
      ...(allowOrigin ? { 'access-control-allow-origin': allowOrigin } : {}),
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-max-age': '3600',
      'vary': 'Origin',
    };
    const security = {
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'x-frame-options': 'DENY',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
      'cache-control': 'no-store',
    };
    const send = (status, body, extra = {}) => {
      // If origin is explicitly allowlisted, echo it only when matched; reject mismatches are handled below.
      const headers = { 'content-type': 'application/json; charset=utf-8', ...security, ...cors, ...extra };
      if (allowOrigin && allowOrigin !== '*' && origin && origin !== allowOrigin) {
        // don't reflect untrusted origins
        delete headers['access-control-allow-origin'];
      }
      res.writeHead(status, headers);
      res.end(JSON.stringify(body));
    };
    const mapError = (e) => {
      if (e?.code === 'invalid-argument') send(400, { error: 'invalid_argument', message: e.message });
      else if (e?.code === 'conflict') send(409, { error: 'conflict', message: e.message });
      else if (e?.code === 'permission-denied') send(403, { error: 'permission_denied' });
      else if (e?.code === 'not-found') send(404, { error: 'not_found' });
      else send(500, { error: 'internal_error' });
    };
    const readBody = async () => {
      let raw = '';
      let size = 0;
      let tooLarge = false;
      try {
        for await (const chunk of req) {
          size += chunk.length;
          if (size > maxBodyBytes) { tooLarge = true; continue; } // keep draining so the client gets the response
          raw += chunk;
        }
      } catch { send(400, { error: 'bad_request' }); return null; }
      if (tooLarge) { send(413, { error: 'payload_too_large' }); return null; }
      try { return JSON.parse(raw || '{}'); } catch { send(400, { error: 'invalid_json' }); return null; }
    };
    const resolveActor = async () => {
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token || !auth || !store) return null;
      try {
        const { uid } = await auth.verifyIdToken(token);
        const doc = await store.getDoc('users', uid);
        if (!doc) return null;
        const status = String(doc.status || 'active');
        if (['suspended', 'inactive', 'archived'].includes(status)) return null; // a suspended account has no access
        const actor = { ...doc, user_id: doc.user_id || uid };
        // A parent's linked child is server truth in /parents (same source as the trusted API);
        // a stale users.student_id must never widen or redirect what a parent can see.
        if (doc.role === 'parent') {
          const link = pickParentLink(await store.list('parents').catch(() => []), uid);
          const linked = link && typeof link.student_id === 'string' ? link.student_id : '';
          if (linked) actor.student_id = linked;
        }
        return actor;
      } catch { return null; }
    };

    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }

    if (url.pathname === ENROLL_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const retryAfter = rateLimited(req);
      if (retryAfter != null) { send(429, { error: 'rate_limited' }, { 'retry-after': String(retryAfter) }); return; }
      if (enrollmentSecret && !constantTimeEqual(req.headers['x-enrollment-secret'] || '', enrollmentSecret)) { send(403, { error: 'forbidden' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(201, await service(payload)); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === SUMMARY_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try { send(200, await getSchoolSummary(store, { actor })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === DELETION_REQUEST_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try { send(200, await requestAccountDeletion(store, { actor })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === PROFILE_PATH) {
      if (!['GET', 'POST'].includes(req.method)) { send(405, { error: 'method_not_allowed' }, { allow: 'GET, POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      if (req.method === 'GET') {
        const doc = await store.getDoc('users', actor.user_id);
        if (!doc) { send(404, { error: 'not_found' }); return; }
        send(200, { profile: doc.profile || {} });
        return;
      }
      const payload = await readBody();
      if (payload === null) return;
      try {
        let profile;
        await store.runTransaction(async (tx) => {
          const doc = await tx.get('users', actor.user_id);
          if (!doc) throw new EnrollmentError('not-found', 'user not found');
          const merged = mergeProfile(doc.profile || {}, payload);
          if (!merged.ok) throw new EnrollmentError('invalid-argument', merged.errors.join('; '));
          await tx.update('users', actor.user_id, { profile: merged.profile });
          profile = merged.profile;
        });
        send(200, { status: 'updated', profile });
      } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === PORTAL_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try { send(200, await getPortal({ actor, store })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === MESSAGES_PATH) {
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      if (req.method === 'GET') {
        try { send(200, { messages: await listMessages({ actor, store }) }); } catch (e) { mapError(e); }
        return;
      }
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'GET, POST' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(201, await sendMessage({ ...payload, actor, store })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === FINANCE_PATH) {
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      if (req.method === 'GET') {
        try { send(200, await listFinanceEntries({ actor, store })); } catch (e) { mapError(e); }
        return;
      }
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'GET, POST' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(201, await recordFinanceEntry({ ...payload, actor, store })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === PAYROLL_PATH) {
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      if (req.method === 'GET') {
        try { send(200, { payroll: await listPayroll({ actor, store }) }); } catch (e) { mapError(e); }
        return;
      }
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'GET, POST' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(201, await recordPayroll({ ...payload, actor, store })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === STAFF_ATTENDANCE_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try { send(200, { staff_attendance: await listStaffAttendance({ actor, store }) }); } catch (e) { mapError(e); }
      return;
    }

    if ([STAFF_CHECK_IN_PATH, STAFF_CHECK_OUT_PATH].includes(url.pathname)) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try {
        if (url.pathname === STAFF_CHECK_IN_PATH) send(201, await checkInStaff({ ...payload, actor, store }));
        else send(200, await checkOutStaff({ ...payload, actor, store }));
      } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === ANALYTICS_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try { send(200, await getAnalytics({ actor, store })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === REPORT_CARD_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try {
        send(200, await getReportCard({ actor, store, student_id: url.searchParams.get('student_id') || '', term: url.searchParams.get('term') || '' }));
      } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === EXPORT_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try {
        const csv = await exportCsv({ actor, store, type: url.searchParams.get('type') || '' });
        res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', ...cors });
        res.end(csv);
      } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === EXPORT_PEDALION_ROSTER_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try {
        const payload = await exportPedalionRoster({ actor, store, class_id: url.searchParams.get('class_id') || '', term_id: url.searchParams.get('term_id') || '' });
        send(200, payload);
      } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === IMPORT_GRADES_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(201, await importGradesCsv({ ...payload, actor, store })); } catch (e) { mapError(e); }
      return;
    }

    // PASMS-HANDOFF: validate/import Pedalion assignment export JSON (persists accepted rows)
    if (url.pathname === IMPORT_PEDALION_ASSIGNMENTS_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(200, await importPedalionAssignments({ actor, store, payload })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === ONBOARDING_TEMPLATE_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      if (!canManageUsers(actor)) { send(403, { error: 'permission_denied' }); return; }
      res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', ...cors });
      res.end(staffTemplate());
      return;
    }

    if ([ONBOARDING_PREVIEW_PATH, ONBOARDING_IMPORT_PATH].includes(url.pathname)) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try {
        if (url.pathname === ONBOARDING_PREVIEW_PATH) send(200, await previewStaffCsv({ ...payload, actor, store }));
        else send(201, await (onboardingService || importStaffCsv)({ ...payload, actor, store }));
      } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === ATTENDANCE_PATH) {
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      if (req.method === 'GET') {
        try { send(200, { attendance: await listAttendance({ actor, store }) }); } catch (e) { mapError(e); }
        return;
      }
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'GET, POST' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(201, await recordAttendance({ ...payload, actor, store })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === GRADEBOOK_PATH) {
      if (req.method !== 'GET') { send(405, { error: 'method_not_allowed' }, { allow: 'GET' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      try { send(200, { grades: await listGrades({ actor, store }) }); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === GRADEBOOK_GRADES_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(201, await recordGrade({ ...payload, actor, store })); } catch (e) { mapError(e); }
      return;
    }

    if ([ROSTER_STUDENTS_PATH, ROSTER_STUDENT_REMOVE_PATH, ROSTER_CLASSES_PATH].includes(url.pathname)) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try {
        if (url.pathname === ROSTER_STUDENTS_PATH) send(201, await addStudent({ ...payload, actor, store }));
        else if (url.pathname === ROSTER_STUDENT_REMOVE_PATH) send(200, await removeStudent({ ...payload, actor, store }));
        else send(201, await addClass({ ...payload, actor, store }));
      } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === OWN_PASSWORD_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const retryAfter = rateLimited(req);
      if (retryAfter != null) { send(429, { error: 'rate_limited' }, { 'retry-after': String(retryAfter) }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(200, await changeOwnPassword({ ...payload, actor, store, auth })); } catch (e) { mapError(e); }
      return;
    }

    if (url.pathname === CREDENTIALS_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const retryAfter = rateLimited(req);
      if (retryAfter != null) { send(429, { error: 'rate_limited' }, { 'retry-after': String(retryAfter) }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(200, await changeAccountCredentials({ ...payload, actor, store, auth })); } catch (e) { mapError(e); }
      return;
    }

    send(404, { error: 'not_found' });
  };
}
