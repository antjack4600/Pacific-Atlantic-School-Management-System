// Pacific Atlantic School Management System — enrollment HTTP handler.
//
// Minimal JSON endpoint used by the website enrollment page:
//   OPTIONS /v1/schools/enroll   -> CORS preflight
//   POST    /v1/schools/enroll   -> enqueue the reviewed enrollment request
//
// No framework, no secrets in errors. The service is injected so the handler
// runs against a local store in development and Firestore in production.

export const ENROLL_PATH = '/v1/schools/enroll';

export function createEnrollmentHandler({ service, corsOrigin = '*', maxBodyBytes = 1_000_000 } = {}) {
  if (typeof service !== 'function') throw new Error('invalid-argument: service function required');

  return async function enrollmentHandler(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    const cors = {
      'access-control-allow-origin': corsOrigin,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '3600',
    };
    const send = (status, body, extra = {}) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...cors, ...extra });
      res.end(JSON.stringify(body));
    };

    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
    if (url.pathname !== ENROLL_PATH) { send(404, { error: 'not_found' }); return; }
    if (req.method !== 'POST') { send(405, { error: 'method_not_allowed' }, { allow: 'POST' }); return; }

    let raw = '';
    let size = 0;
    let tooLarge = false;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > maxBodyBytes) { tooLarge = true; continue; } // keep draining so the client gets the response
        raw += chunk;
      }
    } catch { send(400, { error: 'bad_request' }); return; }
    if (tooLarge) { send(413, { error: 'payload_too_large' }); return; }

    let payload;
    try { payload = JSON.parse(raw || '{}'); } catch { send(400, { error: 'invalid_json' }); return; }

    try {
      const out = await service(payload);
      send(201, out);
    } catch (e) {
      if (e?.code === 'invalid-argument') send(400, { error: 'invalid_argument', message: e.message });
      else if (e?.code === 'conflict') send(409, { error: 'conflict', message: e.message });
      else if (e?.code === 'permission-denied') send(403, { error: 'permission_denied' });
      else send(500, { error: 'internal_error' });
    }
  };
}
