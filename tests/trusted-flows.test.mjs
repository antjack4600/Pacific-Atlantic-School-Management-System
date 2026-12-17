// Trusted data flows: online/offline switch and finance response normalization.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrustedFlows, normalizeTrustedFinance } from '../app/electron/trusted-flows.mjs';

const local = {
  getGrades: async () => ({ grades: [{ grade_id: 'local-g' }] }),
  getFinance: async () => ({ records: [{ record_id: 'local-r' }], totals: { balance: 1 } }),
};

test('requires getClient and local getGrades/getFinance', () => {
  assert.throws(() => createTrustedFlows({ local }), /getClient required/);
  assert.throws(() => createTrustedFlows({ getClient: () => null }), /local getGrades\/getFinance required/);
  assert.throws(() => createTrustedFlows({ getClient: () => null, local: { getGrades: () => {} } }), /local getGrades\/getFinance required/);
});

test('falls back to the local stores when not signed in', async () => {
  const flows = createTrustedFlows({ getClient: () => null, local });
  assert.deepEqual(await flows.getGrades({}), { source: 'local', grades: [{ grade_id: 'local-g' }] });
  const fin = await flows.getFinance({});
  assert.equal(fin.source, 'local');
  assert.deepEqual(fin.records, [{ record_id: 'local-r' }]);
});

test('uses the trusted client when signed in and forwards only allowed filters', async () => {
  const calls = [];
  const client = {
    grades: async (f) => { calls.push(['grades', f]); return { grades: [{ grade_id: 'trusted-g' }] }; },
    finance: async (f) => { calls.push(['finance', f]); return { records: [] }; },
  };
  const flows = createTrustedFlows({ getClient: () => client, local });
  const g = await flows.getGrades({ student_id: 's1' });
  assert.equal(g.source, 'trusted');
  assert.deepEqual(g.grades, [{ grade_id: 'trusted-g' }]);
  assert.deepEqual(calls[0], ['grades', { student_id: 's1' }]);
  await flows.getFinance({ student_id: 's1', role: 'admin', junk: 1 });
  assert.deepEqual(calls[1], ['finance', { student_id: 's1' }], 'no client role or unknown args forwarded');
});

test('normalizeTrustedFinance rebuilds the local finance view and scrubs secrets', () => {
  const out = normalizeTrustedFinance({
    records: [
      { record_id: 'a', student_id: 's1', type: 'charge', amount: 100, recorded_at: '2026-12-15T00:00:00Z', authorization: 'secret' },
      { record_id: 'b', student_id: 's1', type: 'payment', amount: 40, recorded_at: '2026-12-16T00:00:00Z' },
    ],
  }, { student_id: 's1' });
  assert.deepEqual(out.records.map((r) => r.record_id), ['b', 'a'], 'newest first');
  assert.ok(out.records.every((r) => r.authorization === undefined), 'no secrets');
  assert.equal(out.totals.charged, 100);
  assert.equal(out.totals.paid, 40);
  assert.equal(out.studentBalance, 60);
  assert.equal(out.disbursement, 'not_processed');
  assert.equal(out.tax_withholding, 'not_calculated');
  assert.equal(out.no_payment, true);
  assert.ok(out.aging && out.byPeriod && out.byAccountTag);
});
