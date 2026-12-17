// Trusted backend configuration (server + login page URLs). NO secrets live here:
// the signed-in session stays in memory in the Electron main process.
import fs from 'node:fs'
import path from 'node:path'

export const TRUSTED_CONFIG_FILE = 'trusted-backend.json'

function httpUrl(value, name, { allowEmpty = true } = {}) {
  const s = String(value ?? '').trim()
  if (!s) {
    if (allowEmpty) return ''
    throw new Error(`invalid-argument: ${name} required`)
  }
  let url
  try { url = new URL(s) } catch { throw new Error(`invalid-argument: ${name} must be an absolute URL`) }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`invalid-argument: ${name} must be http(s)`)
  return url.origin + url.pathname.replace(/\/+$/, '')
}

/** Validate and normalize the stored config; empty values mean "not configured". */
export function normalizeTrustedConfig(input = {}) {
  const src = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {}
  return {
    serverUrl: httpUrl(src.serverUrl, 'serverUrl'),
    loginUrl: httpUrl(src.loginUrl, 'loginUrl'),
  }
}

export function readTrustedConfig(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8')
    const data = JSON.parse(raw)
    return normalizeTrustedConfig(data)
  } catch {
    return { serverUrl: '', loginUrl: '' }
  }
}

/** Atomic write (tmp + rename), mode 600. Stores only URLs - never a token. */
export function writeTrustedConfig(filePath, cfg) {
  const clean = normalizeTrustedConfig(cfg)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(clean, null, 2), { mode: 0o600 })
  fs.renameSync(tmp, filePath)
  try { fs.chmodSync(filePath, 0o600) } catch { /* best effort on odd filesystems */ }
  return clean
}
