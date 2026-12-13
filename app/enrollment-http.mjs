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

import { getSchoolSummary, changeAccountCredentials } from './school-dashboard.mjs';

export const ENROLL_PATH = '/v1/schools/enroll';
export const SUMMARY_PATH = '/v1/schools/summary';
export const CREDENTIALS_PATH = '/v1/accounts/credentials';

export function createEnrollmentHandler({ service, corsOrigin = '*', maxBodyBytes = 1_000_000, store = null, auth = null } = {}) {
  if (typeof service !== 'function') throw new Error('invalid-argument: service function required');

  return async function enrollmentHandler(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    const cors = {
      'access-control-allow-origin': corsOrigin,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-max-age': '3600',
    };
    const send = (status, body, extra = {}) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...cors, ...extra });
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
        return doc ? { ...doc, user_id: doc.user_id || uid } : null;
      } catch { return null; }
    };

    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }

    if (url.pathname === ENROLL_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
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

    if (url.pathname === CREDENTIALS_PATH) {
      if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }
      const actor = await resolveActor();
      if (!actor) { send(401, { error: 'unauthorized' }); return; }
      const payload = await readBody();
      if (payload === null) return;
      try { send(200, await changeAccountCredentials({ actor, store, auth, ...payload })); } catch (e) { mapError(e); }
      return;
    }

    send(404, { error: 'not_found' });
  };
}
