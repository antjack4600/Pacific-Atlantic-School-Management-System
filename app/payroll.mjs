// Payroll (local-first, accounting-style). HR/finance calculates pay; staff view own pay + pay stub.
// NOT a real payment processor; NO tax-withholding/jurisdiction/legal guarantees; NO disbursement; NO payment provider; NO secrets.
// Pay = base salary + allowances - deductions (+ overtime). Gross/net computed; flat scalar; spreadsheet-compatible.

export const PAY_TYPES = ['salary', 'hourly'];
export const ALLOWANCE_TYPES = ['allowance'];
export const DEDUCTION_TYPES = ['deduction'];

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Calculate one pay period for one staff member.
 * @param {object} input
 *   staff_id, staff_name?, pay_type('salary'|'hourly'), base_amount, hours?, overtime_hours?, overtime_rate?,
 *   allowances?: [{label, amount}], deductions?: [{label, amount}], period_label?, period_start?, period_end?, paid_at?
 */
export function calculatePay(input = {}) {
  const staff_id = String(input.staff_id ?? '').trim();
  if (!staff_id) throw new Error('invalid-argument: staff_id required');
  const pay_type = input.pay_type === 'hourly' ? 'hourly' : 'salary';
  const base_amount = num(input.base_amount);
  if (base_amount < 0) throw new Error('invalid-argument: base_amount >= 0');

  let regular = 0; let overtime = 0;
  if (pay_type === 'hourly') {
    const hours = num(input.hours ?? 0); const rate = base_amount; const otHours = num(input.overtime_hours ?? 0); const otRate = input.overtime_rate != null ? num(input.overtime_rate) : rate * 1.5;
    if (hours < 0 || otHours < 0 || otRate < 0) throw new Error('invalid-argument: hours/rates >= 0');
    regular = hours * rate; overtime = otHours * otRate;
  } else {
    regular = base_amount; // salary for period
    overtime = 0;
  }

  const allowances = list(input.allowances);
  const deductions = list(input.deductions);
  const allowance_total = round2(sum(allowances));
  const deduction_total = round2(sum(deductions));
  const gross = round2(regular + overtime + allowance_total);
  const net = round2(gross - deduction_total);

  return {
    payroll_id: String(input.payroll_id ?? `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    staff_id, staff_name: typeof input.staff_name === 'string' ? input.staff_name : '',
    pay_type, base_amount: round2(base_amount),
    period_label: typeof input.period_label === 'string' ? input.period_label : '',
    period_start: typeof input.period_start === 'string' ? input.period_start : null,
    period_end: typeof input.period_end === 'string' ? input.period_end : null,
    hours: pay_type === 'hourly' ? num(input.hours) : null,
    overtime_hours: pay_type === 'hourly' ? num(input.overtime_hours) : null,
    regular_pay: round2(regular), overtime_pay: round2(overtime),
    allowances: allowances.map((a) => ({ label: String(a.label ?? ''), amount: round2(num(a.amount)) })),
    allowance_total,
    deductions: deductions.map((d) => ({ label: String(d.label ?? ''), amount: round2(num(d.amount)) })),
    deduction_total,
    gross_pay: gross, net_pay: net,
    paid_at: typeof input.paid_at === 'string' ? input.paid_at : null,
    // honest flags
    disbursement: 'not_processed', // no payment provider wired
    tax_withholding: 'not_calculated', // not a tax/legal calculation
  };
}

// A printable pay stub (plain object; CSV-compatible flat fields + line items). Staff see own.
export function payStub(pay) {
  return {
    ...pay,
    stub_lines: [
      { label: 'Regular pay', amount: pay.regular_pay },
      { label: 'Overtime', amount: pay.overtime_pay },
      ...pay.allowances.map((a) => ({ label: `Allowance: ${a.label}`, amount: a.amount })),
      { label: 'Gross pay', amount: pay.gross_pay },
      ...pay.deductions.map((d) => ({ label: `Deduction: ${d.label}`, amount: -d.amount })),
      { label: 'Net pay', amount: pay.net_pay },
    ],
  };
}

// CSV export (spreadsheet-compatible) of payroll rows (flat scalars + allowance/deduction summaries).
export function payrollToCsv(rows) {
  const cols = ['payroll_id', 'staff_id', 'staff_name', 'pay_type', 'period_label', 'base_amount', 'hours', 'overtime_hours', 'regular_pay', 'overtime_pay', 'allowance_total', 'deduction_total', 'gross_pay', 'net_pay', 'paid_at', 'disbursement', 'tax_withholding'];
  const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [cols.join(',')];
  for (const r of rows || []) out.push(cols.map((c) => esc(r[c])).join(','));
  return out.join('\r\n') + '\r\n';
}

function num(v) { const n = Number(v); if (!Number.isFinite(n)) throw new Error('invalid-argument: amount must be a finite number'); return n; }
function list(v) { return Array.isArray(v) ? v : []; }
function sum(items) { return items.reduce((s, x) => s + num(x.amount ?? 0), 0); }
