// Trusted API HTTP handler: routing, auth header, CORS, method/body validation,
// error mapping (no internals leaked), and the parent-portal wiring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createTrustedHandler, filtersFromUrl } from '../app/trusted-server.mjs';

function fakeReq({ method = 'GET', url = '/', headers = {}, body = '' } = {}) {
  const req = Readable.from(body ? [Buffer.from(body)] : []);
  req.method = method;
  req.url = url;
  req.headers = headers;
  return req;
}

function fakeRes() {
  const out = { status: null, headers: {}, body: undefined };
  const res = {
    writeHead(status, headers = {}) { out.status = status; out.headers = { ...out.headers, ...headers }; },
    setHeader(k, v) { out.headers[k] = v; },
    end(chunk) { out.body = chunk === undefined ? undefined : JSON.parse(String(chunk)); },
  };
  return { res, out };
}

async function call(handler, opts) {
  const { res, out } = fakeRes();
  await handler(fakeReq(opts), res);
  return out;
}

function fakeApi(overrides = {}) {
  const calls = [];
  const rec = (name) => async (...args) => { calls.push([name, ...args]); return { from: name, args }; };
  const api = {
    getParentPortal: rec('getParentPortal'),
    getGrades: rec('getGrades'),
    getFinance: rec('getFinance'),
    getPayroll: rec('getPayroll'),
    getStaffAttendance: rec('getStaffAttendance'),
    getAudit: rec('getAudit'),
    getOrganizations: rec('getOrganizations'),
    getReconciliation: rec('getReconciliation'),
    exportData: rec('exportData'),
    submitGrade: rec('submitGrade'),
    createFinance: rec('createFinance'),
    ...overrides,
  };
  return { api, calls };
}

test('filtersFromUrl keeps only flat scalar params', () => {
  const f = filtersFromUrl(new URL('http://x/api/grades?student_id=s1&school_id=sc1&evil[a]=1&long=' + 'x'.repeat(300)));
  assert.deepEqual(f, { student_id: 's1', school_id: 'sc1' });
});

test('handler requires api', () => {
  assert.throws(() => createTrustedHandler({}), /api required/);
});

test('healthz is public and origin-checked', async () => {
  const { api } = fakeApi();
  const handler = createTrustedHandler({ api, allowedOrigin: 'http://app.example' });
  let out = await call(handler, { url: '/healthz' });
  assert.equal(out.status, 200);
  assert.deepEqual(out.body, { ok: true });
  out = await call(handler, { url: '/healthz', headers: { origin: 'http://evil.example' } });
  assert.equal(out.status, 403);
});

test('api routes require a Bearer token', async () => {
  const { api } = fakeApi();
  const handler = createTrustedHandler({ api });
  for (const url of ['/api/parent/portal', '/api/grades', '/api/finance']) {
    const out = await call(handler, { url });
    assert.equal(out.status, 401, url);
    assert.deepEqual(out.body, { error: 'unauthenticated' });
  }
});

test('parent portal: token passed to the api; result returned', async () => {
  const { api, calls } = fakeApi();
  const handler = createTrustedHandler({ api });
  const out = await call(handler, { url: '/api/parent/portal', headers: { authorization: 'Bearer tok123' } });
  assert.equal(out.status, 200);
  assert.equal(out.body.from, 'getParentPortal');
  assert.deepEqual(calls[0], ['getParentPortal', 'tok123']);
});

test('GET routes pass query filters; POST routes pass parsed JSON', async () => {
  const { api, calls } = fakeApi();
  const handler = createTrustedHandler({ api });
  await call(handler, { url: '/api/grades?student_id=s1&x=1', headers: { authorization: 'Bearer t' } });
  await call(handler, { method: 'POST', url: '/api/export', headers: { authorization: 'Bearer t' }, body: '{"type":"finance"}' });
  assert.deepEqual(calls[0], ['getGrades', { student_id: 's1', x: '1' }, 't']);
  assert.deepEqual(calls[1], ['exportData', { type: 'finance' }, 't']);
});

test('unknown path 404; wrong method 405 with Allow; bad JSON 400; oversized body 400', async () => {
  const { api } = fakeApi();
  const handler = createTrustedHandler({ api });
  const auth = { authorization: 'Bearer t' };
  let out = await call(handler, { url: '/api/nope', headers: auth });
  assert.equal(out.status, 404);
  out = await call(handler, { method: 'POST', url: '/api/payroll', headers: auth, body: '{}' });
  assert.equal(out.status, 405);
  assert.match(out.headers.Allow, /GET/);
  out = await call(handler, { method: 'POST', url: '/api/export', headers: auth, body: '{not json' });
  assert.equal(out.status, 400);
  out = await call(handler, { method: 'POST', url: '/api/export', headers: auth, body: JSON.stringify({ pad: 'x'.repeat(200_000) }) });
  assert.equal(out.status, 400);
});

test('error mapping: unauthenticated 401, permission-denied 403, invalid-argument 400, other 500 without internals', async () => {
  const mk = (message) => fakeApi({ getGrades: async () => { throw new Error(message); } });
  const auth = { authorization: 'Bearer t' };
  for (const [message, status, error] of [
    ['unauthenticated', 401, 'unauthenticated'],
    ['permission-denied: cross-school filter', 403, 'permission-denied'],
    ['invalid-argument: bad filter', 400, 'invalid-argument'],
    ['secret internal detail XYZ', 500, 'internal'],
  ]) {
    const { api } = mk(message);
    const out = await call(createTrustedHandler({ api }), { url: '/api/grades', headers: auth });
    assert.equal(out.status, status, message);
    assert.deepEqual(out.body, { error });
  }
});

test('CORS: preflight allowed only for known path + exact origin; simple responses echo origin', async () => {
  const { api } = fakeApi();
  const handler = createTrustedHandler({ api, allowedOrigin: 'http://app.example' });
  let out = await call(handler, { method: 'OPTIONS', url: '/api/grades', headers: { origin: 'http://app.example' } });
  assert.equal(out.status, 204);
  assert.equal(out.headers['Access-Control-Allow-Origin'], 'http://app.example');
  out = await call(handler, { method: 'OPTIONS', url: '/api/nope', headers: { origin: 'http://app.example' } });
  assert.equal(out.status, 403);
  out = await call(handler, { method: 'OPTIONS', url: '/api/grades', headers: { origin: 'http://evil.example' } });
  assert.equal(out.status, 403);
  out = await call(handler, { url: '/healthz', headers: { origin: 'http://app.example' } });
  assert.equal(out.headers['Access-Control-Allow-Origin'], 'http://app.example');
});

test('write routes: POST /api/grades and /api/finance pass the body to the api', async () => {
  const { api, calls } = fakeApi();
  const handler = createTrustedHandler({ api });
  const auth = { authorization: 'Bearer t' };
  await call(handler, { method: 'POST', url: '/api/grades', headers: auth, body: '{"student_id":"s1","class_id":"c1","score_percent":80}' });
  await call(handler, { method: 'POST', url: '/api/finance', headers: auth, body: '{"student_id":"s1","type":"charge","amount":10}' });
  assert.deepEqual(calls[0], ['submitGrade', { student_id: 's1', class_id: 'c1', score_percent: 80 }, 't']);
  assert.deepEqual(calls[1], ['createFinance', { student_id: 's1', type: 'charge', amount: 10 }, 't']);
});

test('a path with GET only answers 405 for POST and lists the allowed method', async () => {
  const { api } = fakeApi();
  const handler = createTrustedHandler({ api });
  const out = await call(handler, { method: 'POST', url: '/api/payroll', headers: { authorization: 'Bearer t' }, body: '{}' });
  assert.equal(out.status, 405);
  assert.match(out.headers.Allow, /GET/);
});
