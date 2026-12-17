// Trusted data flows for the Electron main process (pure, unit-testable).
//
// When a trusted session exists, grades/finance reads go through the trusted
// API (server-side role + school scope from the verified token). Otherwise the
// app stays local-first. The response always says where the data came from.
import { totals, studentBalance, aging, byPeriod, byAccountTag } from '../finance.mjs'
import { scrubFinance } from '../finance-export.mjs'

/** Shape a trusted /api/finance result like the local finance view (same fields). */
export function normalizeTrustedFinance(result, { student_id = null } = {}) {
  const raw = Array.isArray(result?.records) ? result.records : []
  const sorted = raw.map((r) => scrubFinance(r))
    .sort((a, b) => String(b.recorded_at || '').localeCompare(String(a.recorded_at || '')))
  return scrubFinance({
    records: sorted,
    totals: totals(sorted),
    studentBalance: student_id ? studentBalance(student_id, raw) : null,
    aging: aging(sorted),
    byPeriod: byPeriod(sorted),
    byAccountTag: byAccountTag(sorted),
    disbursement: 'not_processed',
    tax_withholding: 'not_calculated',
    no_payment: true,
  })
}

/**
 * @param {{ getClient: () => object|null, local: { getGrades: Function, getFinance: Function } }} deps
 * getClient returns a trusted client when signed in online, else null.
 */
export function createTrustedFlows({ getClient, local } = {}) {
  if (typeof getClient !== 'function') throw new Error('invalid-argument: getClient required')
  if (!local || typeof local.getGrades !== 'function' || typeof local.getFinance !== 'function') {
    throw new Error('invalid-argument: local getGrades/getFinance required')
  }

  return {
    async getGrades(filters = {}) {
      const client = getClient()
      if (!client) return { source: 'local', ...(await local.getGrades(filters)) }
      return { source: 'trusted', ...(await client.grades(filters || {})) }
    },
    async getFinance(args = {}) {
      const client = getClient()
      if (!client) return { source: 'local', ...(await local.getFinance(args)) }
      const student_id = typeof args?.student_id === 'string' && args.student_id ? args.student_id : null
      const out = await client.finance(student_id ? { student_id } : {})
      return { source: 'trusted', ...normalizeTrustedFinance(out, { student_id }) }
    },
  }
}
