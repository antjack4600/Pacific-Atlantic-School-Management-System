// Finance management (local-first). Per-student charges/payments; totals. No payment processing; no Pedalion.
export const FINANCE_TYPES = ['charge', 'payment'];

export function createFinanceRecord(input = {}) {
  const student_id = String(input.student_id ?? '').trim();
  if (!student_id) throw new Error('invalid-argument: student_id required');
  const amount = Number(input.amount);
  if (!Number.isFinite(amount)) throw new Error('invalid-argument: amount must be a finite number');
  const type = input.type === 'payment' ? 'payment' : 'charge';
  if (amount < 0) throw new Error('invalid-argument: amount must be >= 0');
  return {
    record_id: String(input.record_id ?? `fin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    student_id, amount, type,
    category: typeof input.category === 'string' ? input.category : '', // e.g. tuition, fees, books
    term: typeof input.term === 'string' ? input.term : '',
    note: typeof input.note === 'string' ? input.note : '',
    recorded_at: typeof input.recorded_at === 'string' && input.recorded_at ? input.recorded_at : new Date().toISOString(),
  };
}

// charge adds, payment subtracts. Balance per student (and total).
export function studentBalance(student_id, records) {
  return round2((records || [])
    .filter((r) => r.student_id === student_id)
    .reduce((sum, r) => sum + (r.type === 'payment' ? -r.amount : r.amount), 0));
}

export function totals(records) {
  const charged = (records || []).filter((r) => r.type !== 'payment').reduce((s, r) => s + r.amount, 0);
  const paid = (records || []).filter((r) => r.type === 'payment').reduce((s, r) => s + r.amount, 0);
  const chargedR = round2(charged); const paidR = round2(paid);
  return { charged: chargedR, paid: paidR, balance: round2(chargedR - paidR) };
}

function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
