// Pacific Atlantic School Management System — finance service (website).
//
// Records and lists per-student finance entries for one school on top of the
// finance core (app/finance.mjs). Staff write; students and parents read only
// their own linked student's entries. No payment processing, no disbursement,
// no tax: the core's honest flags are kept. Create-only: entries are never
// overwritten.

import { EnrollmentError } from './school-enrollment-service.mjs';
import { createFinanceRecord, totals, studentBalance } from './finance.mjs';

const STAFF_ROLES = ['admin', 'teacher'];
const isStaff = (u) => u?.account_kind === 'school' || STAFF_ROLES.includes(u?.role);

const clean = (r) => ({
  record_id: r.record_id,
  student_id: r.student_id,
  amount: r.amount,
  type: r.type,
  category: r.category,
  term: r.term,
  note: r.note,
  currency: r.currency,
  recorded_at: r.recorded_at,
});

function asEnrollmentError(e) {
  const msg = String(e?.message || e);
  if (/^invalid-argument:/.test(msg)) return new EnrollmentError('invalid-argument', msg.replace(/^invalid-argument:\s*/, ''));
  if (/^permission-denied:/.test(msg)) return new EnrollmentError('permission-denied', msg.replace(/^permission-denied:\s*/, ''));
  return e;
}

export async function recordFinanceEntry({ actor, store, student_id, amount, type, category = '', term = '', note = '', recorded_at } = {}) {
  if (!actor || !actor.school_id || !actor.user_id) throw new EnrollmentError('permission-denied', 'school scope required');
  if (!isStaff(actor)) throw new EnrollmentError('permission-denied', 'staff account required');
  if (!student_id) throw new EnrollmentError('invalid-argument', 'student_id required');

  return store.runTransaction(async (tx) => {
    const student = await tx.get('students', student_id);
    if (!student) throw new EnrollmentError('not-found', `student ${student_id} not found`);
    if (student.school_id !== actor.school_id) throw new EnrollmentError('permission-denied', 'student is not in your school');
    let record;
    try {
      record = createFinanceRecord({ student_id, amount, type, category, term, note, recorded_at, school_id: actor.school_id, created_by: actor.user_id, source: 'website' });
    } catch (e) { throw asEnrollmentError(e); }
    record.student_id = student.student_id; // keep the canonical enrolled id (the core's safeDocId lowercases)
    const existing = await tx.get('finance', record.record_id);
    if (existing) throw new EnrollmentError('conflict', 'finance record already exists');
    await tx.put('finance', record.record_id, record);
    return clean(record);
  });
}

export async function listFinanceEntries({ actor, store } = {}) {
  if (!actor || !actor.school_id) throw new EnrollmentError('permission-denied', 'school scope required');
  let rows = (await store.list('finance')).filter((r) => r.school_id === actor.school_id);
  if (!isStaff(actor)) rows = rows.filter((r) => actor.student_id && r.student_id === actor.student_id);
  rows.sort((a, b) => String(b.recorded_at || '').localeCompare(String(a.recorded_at || '')));
  const balances = [...new Set(rows.map((r) => r.student_id))].sort()
    .map((student_id) => ({ student_id, balance: studentBalance(student_id, rows) }));
  return { entries: rows.map(clean), totals: totals(rows), balances };
}
