// Trusted API client: URL/query building, bearer token, error mapping, no token leakage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrustedClient, normalizeBaseUrl } from '../app/trusted-client.mjs';

function fakeFetch(response = {}) {
  const calls = [];
  const impl = async (url, opts) => {
    calls.push({ url: String(url), opts });
    const { status = 200, body = {} } = response;
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { impl, calls };
}

test('normalizeBaseUrl requires an absolute http(s) URL and strips trailing slashes', () => {
  assert.equal(normalizeBaseUrl('https://api.example.com/'), 'https://api.example.com');
  assert.equal(normalizeBaseUrl('http://127.0.0.1:8787/base/'), 'http://127.0.0.1:8787/base');
  assert.throws(() => normalizeBaseUrl(''), /baseUrl required/);
  assert.throws(() => normalizeBaseUrl('not a url'), /absolute URL/);
  assert.throws(() => normalizeBaseUrl('ftp://x'), /http\(s\)/);
});

test('client requires getIdToken and fetch', () => {
  assert.throws(() => createTrustedClient({ baseUrl: 'http://x', fetchImpl: async () => {} }), /getIdToken/);
  assert.throws(() => createTrustedClient({ baseUrl: 'http://x', getIdToken: () => 't', fetchImpl: null }), /fetch required/);
});

test('parentPortal sends the bearer token to /api/parent/portal', async () => {
  const { impl, calls } = fakeFetch({ body: { role: 'parent' } });
  const client = createTrustedClient({ baseUrl: 'http://127.0.0.1:8787', getIdToken: () => 'tok', fetchImpl: impl });
  const out = await client.parentPortal();
  assert.deepEqual(out, { role: 'parent' });
  assert.equal(calls[0].url, 'http://127.0.0.1:8787/api/parent/portal');
  assert.equal(calls[0].opts.headers.Authorization, 'Bearer tok');
});

test('query filters are encoded and empty values dropped', async () => {
  const { impl, calls } = fakeFetch();
  const client = createTrustedClient({ baseUrl: 'http://x', getIdToken: async () => 't', fetchImpl: impl });
  await client.grades({ student_id: 's1', school_id: '', other: null });
  assert.equal(calls[0].url, 'http://x/api/grades?student_id=s1');
});

test('POST routes send JSON bodies', async () => {
  const { impl, calls } = fakeFetch();
  const client = createTrustedClient({ baseUrl: 'http://x', getIdToken: () => 't', fetchImpl: impl });
  await client.exportData({ type: 'finance' });
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].opts.body), { type: 'finance' });
});

test('errors carry the server message and status; missing token is unauthenticated', async () => {
  const { impl } = fakeFetch({ status: 403, body: { error: 'permission-denied' } });
  const client = createTrustedClient({ baseUrl: 'http://x', getIdToken: () => 't', fetchImpl: impl });
  await assert.rejects(() => client.finance({}), (e) => e.status === 403 && /permission-denied/.test(e.message));
  const noToken = createTrustedClient({ baseUrl: 'http://x', getIdToken: () => '', fetchImpl: impl });
  await assert.rejects(() => noToken.parentPortal(), /unauthenticated/);
});
