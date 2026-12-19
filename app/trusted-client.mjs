// Trusted API client (browser/app safe). Talks to app/trusted-server.mjs.
//
// The client never holds a role and never decides access: it only attaches the
// caller's Firebase ID token and forwards the server's answer. Tokens are never
// logged or stored here - `getIdToken` is provided by the caller (in memory).
//
//   const client = createTrustedClient({ baseUrl, getIdToken })
//   const portal = await client.parentPortal()

export function normalizeBaseUrl(baseUrl) {
  if (typeof baseUrl !== 'string' || !baseUrl.trim()) throw new Error('invalid-argument: baseUrl required')
  let url
  try { url = new URL(baseUrl) } catch { throw new Error('invalid-argument: baseUrl must be an absolute URL') }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid-argument: baseUrl must be http(s)')
  return url.origin + url.pathname.replace(/\/+$/, '')
}

export function createTrustedClient({ baseUrl, getIdToken, fetchImpl = globalThis.fetch, timeoutMs = 30000 } = {}) {
  const base = normalizeBaseUrl(baseUrl)
  if (typeof getIdToken !== 'function') throw new Error('invalid-argument: getIdToken function required')
  if (typeof fetchImpl !== 'function') throw new Error('invalid-argument: fetch required')

  async function call(path, { method = 'GET', query = null, body = null } = {}) {
    const token = await getIdToken()
    if (typeof token !== 'string' || !token.trim()) throw new Error('unauthenticated')
    const url = new URL(base + path)
    for (const [k, v] of Object.entries(query || {})) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
    }
    const headers = { Authorization: `Bearer ${token}` }
    if (body !== null) headers['Content-Type'] = 'application/json'
    const res = await fetchImpl(url, {
      method,
      headers,
      body: body === null ? undefined : JSON.stringify(body),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const err = new Error(data.error || `http-${res.status}`)
      err.status = res.status
      throw err
    }
    return data
  }

  return {
    parentPortal: () => call('/api/parent/portal'),
    grades: (query) => call('/api/grades', { query }),
    submitGrade: (data) => call('/api/grades', { method: 'POST', body: data || {} }),
    finance: (query) => call('/api/finance', { query }),
    createFinance: (data) => call('/api/finance', { method: 'POST', body: data || {} }),
    payroll: (query) => call('/api/payroll', { query }),
    staffAttendance: (query) => call('/api/staff-attendance', { query }),
    audit: (query) => call('/api/audit', { query }),
    organizations: (query) => call('/api/organizations', { query }),
    reconciliation: (body) => call('/api/reconciliation', { method: 'POST', body: body || {} }),
    exportData: (body) => call('/api/export', { method: 'POST', body: body || {} }),
  }
}
