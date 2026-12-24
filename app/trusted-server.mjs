// Minimal HTTPS-behind-proxy trusted API process for the Spark Firebase project.
// This process is server-side only; never import it into an Electron renderer.
//
//   PASMS_FIREBASE_SERVICE_ACCOUNT=/path/key.json PASMS_FIREBASE_PROJECT_ID=... node app/trusted-server.mjs
//
// Routes (Bearer <Firebase ID token> on every /api route):
//   GET  /healthz
//   GET  /api/parent/portal
//   GET  /api/grades | /api/finance | /api/payroll | /api/staff-attendance | /api/audit | /api/organizations
//   POST /api/reconciliation | /api/export
//
// Every route resolves the actor server-side from the verified token and the role
// from /users; the client never supplies a role.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { getFirestore } from 'firebase-admin/firestore'
import { createTrustedSmsApi, initFirebaseAdmin } from './firebase-trusted.mjs'

const MAX_BODY_BYTES = 100_000

/** Query params -> flat scalar filter object (no nested/array input). */
export function filtersFromUrl(url) {
  const out = {}
  for (const [k, v] of url.searchParams) {
    if (/^[a-z_]{1,40}$/.test(k) && v.length <= 200) out[k] = v
  }
  return out
}

function readBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > maxBytes) { reject(new Error('invalid-argument: body too large')); req.destroy(); return }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export function sendJson(res, status, body, origin = null, extraHeaders = {}) {
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    ...(origin ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      Vary: 'Origin',
    } : {}),
    ...extraHeaders,
  })
  res.end(JSON.stringify(body))
}

function statusFor(error) {
  const msg = String(error?.message || error || '')
  if (msg.startsWith('unauthenticated')) return 401
  if (msg.startsWith('permission-denied')) return 403
  if (msg.startsWith('invalid-argument')) return 400
  return 500
}

/**
 * Build the trusted API HTTP handler. Pure wiring: `api` is the trusted API
 * (firebase-trusted.mjs) and `allowedOrigin` an exact origin or null.
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>}
 */
export function createTrustedHandler({ api, allowedOrigin = null, rateLimit = null } = {}) {
  if (!api || typeof api !== 'object') throw new Error('invalid-argument: api required')
  const buckets = new Map();
  const rateLimited = (req) => {
    if (!rateLimit) return null;
    const key = req.socket?.remoteAddress || 'unknown';
    const nowMs = Date.now();
    const recent = (buckets.get(key) || []).filter((t) => nowMs - t < rateLimit.windowMs);
    if (recent.length >= rateLimit.max) { buckets.set(key, recent); return Math.max(1, Math.ceil((rateLimit.windowMs - (nowMs - recent[0])) / 1000)); }
    recent.push(nowMs); buckets.set(key, recent);
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (!v.some((t) => nowMs - t < rateLimit.windowMs)) buckets.delete(k);
    return null;
  };

  // '<METHOD> <path>' -> op. A path may accept several methods.
  const ROUTES = new Map([
    ['GET /api/parent/portal', (apiRef, url, body, token) => apiRef.getParentPortal(token)],
    ['GET /api/grades', (apiRef, url, body, token) => apiRef.getGrades(filtersFromUrl(url), token)],
    ['POST /api/grades', (apiRef, url, body, token) => apiRef.submitGrade(body, token)],
    ['GET /api/finance', (apiRef, url, body, token) => apiRef.getFinance(filtersFromUrl(url), token)],
    ['POST /api/finance', (apiRef, url, body, token) => apiRef.createFinance(body, token)],
    ['GET /api/payroll', (apiRef, url, body, token) => apiRef.getPayroll(filtersFromUrl(url), token)],
    ['GET /api/staff-attendance', (apiRef, url, body, token) => apiRef.getStaffAttendance(filtersFromUrl(url), token)],
    ['GET /api/audit', (apiRef, url, body, token) => apiRef.getAudit(filtersFromUrl(url), token)],
    ['GET /api/organizations', (apiRef, url, body, token) => apiRef.getOrganizations(filtersFromUrl(url), token)],
    ['POST /api/reconciliation', (apiRef, url, body, token) => apiRef.getReconciliation(body, token)],
    ['POST /api/export', (apiRef, url, body, token) => apiRef.exportData(body, token)],
  ]);
  const PATHS = new Set([...ROUTES.keys()].map((k) => k.split(' ')[1]))

  return async function handler(req, res) {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : null
    if (origin && origin !== allowedOrigin) {
      sendJson(res, 403, { error: 'origin-denied' })
      return
    }
    const retryAfter = rateLimited(req);
    if (retryAfter != null) {
      sendJson(res, 429, { error: 'rate-limited' }, origin, { 'Retry-After': String(retryAfter) });
      return
    }
    const url = new URL(req.url || '/', 'http://localhost')

    if (req.method === 'OPTIONS') {
      if (!PATHS.has(url.pathname) || !origin || !allowedOrigin) {
        sendJson(res, 403, { error: 'origin-denied' })
        return
      }
      res.writeHead(204, {
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        Vary: 'Origin',
      })
      res.end()
      return
    }

    if (url.pathname === '/healthz' && req.method === 'GET') {
      sendJson(res, 200, { ok: true }, origin)
      return
    }

    const route = ROUTES.get(`${req.method} ${url.pathname}`)
    if (!route) {
      if (PATHS.has(url.pathname)) {
        const allow = [...ROUTES.keys()].filter((k) => k.endsWith(' ' + url.pathname)).map((k) => k.split(' ')[0])
        res.setHeader('Allow', `${allow.join(', ')}, OPTIONS`)
        sendJson(res, 405, { error: 'method-not-allowed' }, origin)
        return
      }
      sendJson(res, 404, { error: 'not-found' }, origin)
      return
    }

    const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || '')
    if (!match) {
      sendJson(res, 401, { error: 'unauthenticated' }, origin)
      return
    }

    let body = {}
    if (req.method === 'POST') {
      try {
        const raw = await readBody(req)
        body = raw ? JSON.parse(raw) : {}
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, { error: 'invalid-argument' }, origin)
          return
        }
      } catch (error) {
        sendJson(res, 400, { error: 'invalid-argument' }, origin)
        return
      }
    }

    try {
      // The API derives the caller UID, role and scope from trusted records.
      const result = await route(api, url, body, match[1])
      sendJson(res, 200, result, origin)
    } catch (error) {
      const status = statusFor(error)
      sendJson(res, status, { error: status === 500 ? 'internal' : String(error.message).split(':')[0] }, origin)
    }
  }
}

async function main() {
  const serviceAccountPath = process.env.PASMS_FIREBASE_SERVICE_ACCOUNT
  const projectId = process.env.PASMS_FIREBASE_PROJECT_ID
  const apiHost = process.env.PASMS_API_HOST || '127.0.0.1'
  const apiPort = Number(process.env.PASMS_API_PORT || 8787)
  const configuredOrigin = process.env.PASMS_ALLOWED_ORIGIN

  if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
    throw new Error('PASMS_API_PORT must be a valid TCP port')
  }
  let allowedOrigin = null
  if (configuredOrigin) {
    const parsed = new URL(configuredOrigin)
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== configuredOrigin) {
      throw new Error('PASMS_ALLOWED_ORIGIN must be one exact HTTP(S) origin')
    }
    allowedOrigin = parsed.origin
  }

  const adminApp = initFirebaseAdmin({ serviceAccountPath, projectId })
  const db = getFirestore(adminApp)
  const api = createTrustedSmsApi({ adminApp, db })
  const handler = createTrustedHandler({ api, allowedOrigin })
  const server = createServer(handler)
  server.listen(apiPort, apiHost)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
