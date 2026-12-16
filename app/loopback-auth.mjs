// Loopback sign-in receiver for the desktop app.
//
// The desktop app cannot show a password form (renderer security rule), so it
// opens the PASMS website login in the system browser and waits for a one-shot
// callback on 127.0.0.1:
//
//   app  --opens-->  loginUrl?redirect_uri=http://127.0.0.1:PORT/&state=NONCE
//   website login (Firebase) --redirect--> http://127.0.0.1:PORT/callback#state=...&id_token=...
//   callback page (served here) POSTs the fragment to /token (fragments never
//   reach a server, and the token is not put in a query string the browser logs)
//
// The token is held in memory by the caller only. Never written to disk, never logged.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'

const CALLBACK_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Signing in…</title><meta name="referrer" content="no-referrer"></head>
<body style="font-family:system-ui;background:#111827;color:#e8edf2;display:grid;place-items:center;height:100vh;margin:0">
<p id="m">Finishing sign-in…</p>
<script>
const h = new URLSearchParams(location.hash.slice(1));
const q = new URLSearchParams({ state: h.get('state') || '', id_token: h.get('id_token') || '' });
fetch('/token?' + q.toString(), { method: 'POST' })
  .then(function (r) { document.getElementById('m').textContent = r.ok ? 'Signed in. You can close this window.' : 'Sign-in failed. You can close this window.'; })
  .catch(function () { document.getElementById('m').textContent = 'Sign-in failed. You can close this window.'; });
</script></body></html>`

/** Build the website login URL with the loopback redirect + anti-CSRF state. */
export function buildLoginUrl(loginUrl, { redirectUri, state }) {
  const url = new URL(loginUrl)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('state', state)
  return url.toString()
}

/**
 * Start a one-shot loopback receiver on 127.0.0.1.
 * @returns {Promise<{state: string, redirectUri: string, promise: Promise<{idToken: string}>, close: () => void}>}
 */
export function startLoopbackReceiver({ timeoutMs = 5 * 60 * 1000, port = 0 } = {}) {
  const state = randomBytes(16).toString('hex')
  let settle
  const promise = new Promise((resolve, reject) => { settle = { resolve, reject } })
  let done = false
  const finish = (fn, value) => {
    if (done) return
    done = true
    clearTimeout(timer)
    server.close()
    fn(value)
  }
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    if (req.method === 'GET' && url.pathname === '/callback') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
      res.end(CALLBACK_PAGE)
      return
    }
    if (req.method === 'POST' && url.pathname === '/token') {
      const gotState = url.searchParams.get('state') || ''
      const idToken = url.searchParams.get('id_token') || ''
      if (!gotState || gotState !== state) { res.writeHead(403, { 'Cache-Control': 'no-store' }); res.end('bad state'); return }
      if (!idToken) { res.writeHead(400, { 'Cache-Control': 'no-store' }); res.end('missing id_token'); return }
      res.writeHead(204, { 'Cache-Control': 'no-store' })
      res.end()
      finish(settle.resolve, { idToken })
      return
    }
    res.writeHead(404, { 'Cache-Control': 'no-store' })
    res.end()
  })
  const timer = setTimeout(() => finish(settle.reject, new Error('timed-out: no sign-in received')), timeoutMs)
  timer.unref?.()

  return new Promise((resolve, reject) => {
    server.once('error', (e) => { clearTimeout(timer); reject(new Error(`loopback server failed: ${e?.code || 'error'}`)) })
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address()
      resolve({
        state,
        redirectUri: `http://127.0.0.1:${addr.port}/`,
        promise,
        close: () => finish(settle.reject, new Error('closed')),
      })
    })
  })
}
