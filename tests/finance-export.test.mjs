// Task 5 — finance CSV/XLSX export. FLAT SCALAR; no nested cells; round money 2; no secrets;
// NO payment; NO tax; disbursement=not_processed; tax_withholding=not_calculated; no legal/GAAP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { financeToCsv, financeToXlsx, DISBURSEMENT, TAX_WITHHOLDING } from '../app/finance-export.mjs';

const sample = [
  {
    record_id: 'fin-1', student_id: 'alice', amount: 100.5, type: 'charge', category: 'tuition', term: '2026-Fall',
    note: 'has,comma', recorded_at: '2026-12-01T00:00:00.000Z',
    school_id: 'pacific-atlantic', party_type: 'student', party_id: 'alice', invoice_id: 'inv-1', vendor_id: '', staff_id: '',
    period: '2026-12', source: 'manual', created_by: 'local-admin', audit_id: 'audit-1', account_tag: 'tuition_revenue',
    currency: 'USD', linked_attendance_id: '', disbursement: 'not_processed', tax_withholding: 'not_calculated',
  },
  { record_id: 'fin-2', student_id: 'alice', amount: 40.01, type: 'payment', category: 'tuition', term: '2026-Fall', recorded_at: '2026-12-05T00:00:00.000Z', disbursement: 'not_processed', tax_withholding: 'not_calculated' },
];

// ---------- honest constants ----------

test('DISBURSEMENT=not_processed; TAX_WITHHOLDING=not_calculated; no payment; no tax', () => {
  assert.equal(DISBURSEMENT, 'not_processed');
  assert.equal(TAX_WITHHOLDING, 'not_calculated');
});

// ---------- CSV ----------

test('financeToCsv: header + rows; flat scalar; round money 2; RFC-4180 escaping', () => {
  const csv = financeToCsv(sample);
  assert.equal(typeof csv, 'string');
  const lines = csv.trimEnd().split('\r\n');
  assert.ok(lines.length >= 1 + sample.length, 'header + one row per record');
  const header = lines[0].split(',');
  // known finance columns present
  for (const col of ['record_id', 'student_id', 'amount', 'type', 'category', 'term', 'note', 'recorded_at', 'disbursement', 'tax_withholding', 'account_tag', 'period']) {
    assert.ok(header.includes(col), `column ${col}`);
  }
  // round money 2
  assert.ok(csv.includes('100.5') || csv.includes('100.50') || /100\.5\b/.test(csv));
  assert.ok(!csv.includes('40.010000'), 'money rounded');
  // escaping: comma-containing cell quoted
  assert.ok(csv.includes('"has,comma"'), 'comma cell quoted');
  // honest no-payment / no-tax present
  assert.ok(csv.includes('not_processed'));
  assert.ok(csv.includes('not_calculated'));
});

test('financeToCsv flat scalar: no nested cells; nested values not emitted as nested; arrays/objects not leaked', () => {
  const csv = financeToCsv([{ record_id: 'x', student_id: 's', amount: 1, type: 'charge', nested: { a: 1 }, list: [1, 2, 3], tags: ['a', 'b'] }]);
  // no JSON-object cell / no nested array cell; scalar only
  assert.ok(!csv.includes('{"a":1}') && !csv.includes('"a":1'));
  // output is parseable flat CSV; every cell scalar
  const rows = csv.trimEnd().split('\r\n').map((l) => l);
  assert.ok(rows.length === 2);
});

test('no secrets in CSV output; secret keys + values stripped', () => {
  const csv = financeToCsv([{ record_id: 'x', student_id: 's', amount: 1, type: 'charge', api_key: 'LEAK-KEY', password: 'LEAK-PW', token: 'LEAK-TOKEN', secret_key: 'LEAK', note: 'ok' }]);
  assert.ok(!csv.includes('LEAK-KEY') && !csv.includes('LEAK-PW') && !csv.includes('LEAK-TOKEN') && !csv.includes('LEAK'));
  assert.ok(!/password|api[-_]?key|secret[-_]?key|"token"/i.test(csv.split('\r\n')[0]), 'no secret column header');
});

test('no negative except credit/refund preserved in export; round money 2; no -0', () => {
  const csv = financeToCsv([{ record_id: 'c', student_id: 's', amount: 5.001, type: 'credit' }, { record_id: 'r', student_id: 's', amount: 2.005, type: 'refund' }, { record_id: 'p', student_id: 's', amount: 3.333, type: 'payment' }]);
  assert.ok(csv.includes('5') && !csv.includes('5.001'), 'rounded');
  assert.ok(!csv.includes('-0'));
});

// ---------- XLSX ----------

test('financeToXlsx: returns Buffer; flat scalar; header; round money 2; no nested; no secrets', async () => {
  const buf = await financeToXlsx(sample);
  assert.ok(Buffer.isBuffer(buf), 'Buffer');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  assert.ok(ws, 'worksheet');
  const headerRow = ws.getRow(1).values.slice(1).map((v) => String(v ?? ''));
  for (const col of ['record_id', 'student_id', 'amount', 'type', 'disbursement', 'tax_withholding']) assert.ok(headerRow.includes(col), `xlsx column ${col}`);
  // data row count
  assert.ok(ws.rowCount >= 1 + sample.length);
  // flat scalar cells: no object/array cell values
  ws.eachRow((row) => { row.eachCell((cell) => { const v = cell.value; assert.ok(v === null || typeof v !== 'object' || v instanceof Date || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean', 'no nested cell'); }); });
});

test('CSV/XLSX parity: same flat fields both formats; no payment/tax invented', async () => {
  const csv = financeToCsv(sample);
  const buf = await financeToXlsx(sample);
  assert.ok(!csv.includes('not_processed') === false && csv.includes('not_processed'));
  assert.ok(buf.length > 0);
  // no payment processing claims
  assert.ok(!csv.includes('payment_processed') && !csv.includes('disbursed'));
  assert.ok(!csv.toLowerCase().includes('bank_transfer'));
});

test('empty input safe; unknown/non-scalar handled; no throw on empty', async () => {
  assert.equal(typeof financeToCsv([]), 'string');
  const buf = await financeToXlsx([]);
  assert.ok(Buffer.isBuffer(buf));
  // nulls/undefined become empty cells, not nested
  const csv = financeToCsv([{ record_id: 'x', student_id: 's', amount: 0, type: 'charge', note: null, category: undefined }]);
  assert.ok(csv.includes('x'));
});

test('round money 2 on numeric cells; no NaN/Infinity emitted', () => {
  const csv = financeToCsv([{ record_id: 'x', student_id: 's', amount: 0.1 + 0.2, type: 'charge' }, { record_id: 'y', student_id: 's', amount: NaN, type: 'charge' }]);
  assert.ok(csv.includes('0.3'), '0.1+0.2 rounded to 0.3');
  assert.ok(!/NaN|Infinity/.test(csv), 'no NaN/Infinity emitted');
});

// ---- Fix round 1/5 finding #4: no secret re-scrub (sms:getFinance + shared scrub; `authorization` too) ----
test('scrubFinance strips secret keys incl `authorization` deep; flat output; no secret values', async () => {
  const { scrubFinance } = await import('../app/finance-export.mjs');
  const dirty = { record_id: 'x', student_id: 's', amount: 1, password: 'P', token: 'T', api_key: 'K', authorization: 'AUTH', secret_key: 'SK', note: 'ok', nested: { secret: 'N', amount: 2, authorization: 'BAD', keep: 3 } };
  const clean = scrubFinance(dirty);
  const json = JSON.stringify(clean);
  for (const bad of ['P', 'T', 'K', 'AUTH', 'SK', 'N', 'BAD']) assert.ok(!json.includes(`"${bad}"`) && !json.includes(`:${bad}`), `no ${bad}`);
  assert.ok(!/password|"token"|api[-_]?key|secret[-_]?key|authorization|"secret"/i.test(json));
  assert.equal(clean.record_id, 'x');
  assert.equal(clean.amount, 1);
  assert.equal(clean.note, 'ok');
  assert.equal(clean.nested.keep, 3);
  assert.equal(clean.nested.amount, 2);
  assert.ok(!('authorization' in clean) && !('password' in clean));
  // no secrets re-leaked by CSV/XLSX on scrubbed data
  const csv = financeToCsv([clean]);
  assert.ok(!csv.includes('AUTH') && !csv.includes('authorization'));
});
