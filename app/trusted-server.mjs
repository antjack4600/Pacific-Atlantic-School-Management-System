// Minimal HTTPS-behind-proxy trusted API process for the Spark Firebase project.
// This process is server-side only; never import it into an Electron renderer.
import { createServer } from 'node:http'
import { getFirestore } from 'firebase-admin/firestore'
import { createTrustedSmsApi, initFirebaseAdmin } from './firebase-trusted.mjs'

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

function sendJson(res, status, body, origin = null) {
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    ...(origin ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      Vary: 'Origin',
    } : {}),
  })
  res.end(JSON.stringify(body))
}

const server = createServer(async (req, res) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : null
  if (origin && origin !== allowedOrigin) {
    sendJson(res, 403, { error: 'origin-denied' })
    return
  }

  if (req.method === 'OPTIONS') {
    if (new URL(req.url || '/', 'http://localhost').pathname !== '/api/parent/portal' || !origin || !allowedOrigin) {
      sendJson(res, 403, { error: 'origin-denied' })
      return
    }
    res.writeHead(204, {
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      Vary: 'Origin',
    })
    res.end()
    return
  }

  const url = new URL(req.url || '/', 'http://localhost')
  if (url.pathname === '/healthz' && req.method === 'GET') {
    sendJson(res, 200, { ok: true }, origin)
    return
  }

  if (url.pathname !== '/api/parent/portal') {
    sendJson(res, 404, { error: 'not-found' }, origin)
    return
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS')
    sendJson(res, 405, { error: 'method-not-allowed' }, origin)
    return
  }

  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || '')
  if (!match) {
    sendJson(res, 401, { error: 'unauthenticated' }, origin)
    return
  }

  try {
    // The API derives the caller UID, role, and linked child from trusted records.
    const portal = await api.getParentPortal(match[1])
    sendJson(res, 200, portal, origin)
  } catch (error) {
    const status = error?.message === 'unauthenticated' ? 401
      : error?.message === 'permission-denied' ? 403
        : 500
    sendJson(res, status, { error: status === 500 ? 'internal' : error.message }, origin)
  }
})

server.listen(apiPort, apiHost)
