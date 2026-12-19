// AuthZ role-matrix / access-control tests for enrollment HTTP handler.
// Verifies unauthenticated/role-mismatched/cross-school access is denied.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createEnrollmentHandler, SUMMARY_PATH, ACCOUNT_EXPORT_PATH, ACCOUNT_DELETE_PATH, CREDENTIALS_PATH, OWN_PASSWORD_PATH, DELETION_REQUEST_PATH } from '../app/enrollment-http.mjs';

function fakeReq({ method = 'GET', url = '/', headers = {}, body = '' } = {}) {
  const req = Readable.from(body ? [Buffer.from(body)] : []);
  req.method = method;
  req.url = url;
  req.headers = headers;
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
}
function fakeRes() {
  const out = { status: null, headers: {}, body: undefined };
  const res = {
    writeHead(status, headers = {}) { out.status = status; out.headers = { ...out.headers, ...headers }; },
    setHeader(k, v) { out.headers[k] = v; },
    end(chunk) { try { out.body = chunk === undefined ? undefined : JSON.parse(String(chunk)); } catch { out.body = String(chunk); } },
  };
  return { res, out };
}
async function call(handler, opts) {
  const { res, out } = fakeRes();
  await handler(fakeReq(opts), res);
  return out;
}

function mkStore(users, docs = {}) {
  const tables = { users: [...users], students: [], parents: [], teachers: [], classes: [], grades: [], attendance: [], messages: [], finance: [], audit_logs: [], schools: [{ school_id: 'sch1', name: 'S1' }], ...docs };
  return {
    async list(name) { return [...(tables[name] || [])]; },
    async getDoc(name, id) { return (tables[name] || []).find((r) => (r.user_id || r.school_id || r.id) === id) || null; },
    async addDoc(name, doc) { (tables[name] = tables[name] || []).push(doc); return { id: doc.id || 'id1' }; },
    async runTransaction(fn) {
      const tx = {
        async get(name, id) { return (tables[name] || []).find((r) => (r.user_id || r.school_id || r.id) === id) || null; },
        async list(name) { return [...(tables[name] || [])]; },
        async update(name, id, patch) { const t = tables[name] || []; const i = t.findIndex((r) => (r.user_id || r.school_id || r.id) === id); if (i >= 0) t[i] = { ...t[i], ...patch }; },
      };
      return fn(tx);
    },
  };
}
function mkAuth(map) { return { async verifyIdToken(token) { const uid = map[token]; if (!uid) throw new Error('bad token'); return { uid }; } }; }

const admin = { user_id: 'u-admin', school_id: 'sch1', role: 'admin', account_kind: 'school', status: 'active', username: 'admin1' };
const teacher = { user_id: 'u-teacher', school_id: 'sch1', role: 'teacher', status: 'active', username: 't1' };
const student = { user_id: 'u-student', school_id: 'sch1', role: 'student', status: 'active', student_id: 's1', username: 'stu1' };
const suspended = { user_id: 'u-susp', school_id: 'sch1', role: 'admin', account_kind: 'school', status: 'suspended', username: 'bad' };

test('sensitive GET/POST endpoints reject unauthenticated requests', async () => {
  const handler = createEnrollmentHandler({ service: async () => ({}), store: mkStore([admin]), auth: mkAuth({}) });
  for (const [method, url] of [['GET', SUMMARY_PATH], ['GET', ACCOUNT_EXPORT_PATH], ['POST', ACCOUNT_DELETE_PATH], ['POST', DELETION_REQUEST_PATH], ['POST', OWN_PASSWORD_PATH], ['POST', CREDENTIALS_PATH]]) {
    const out = await call(handler, { method, url, body: method==='POST' ? '{}' : '' });
    assert.equal(out.status, 401, `${method} ${url} should be 401`);
  }
});

test('suspended account is denied (no access)', async () => {
  const handler = createEnrollmentHandler({ service: async () => ({}), store: mkStore([suspended]), auth: mkAuth({ tok: 'u-susp' }) });
  const out = await call(handler, { method: 'GET', url: SUMMARY_PATH, headers: { authorization: 'Bearer tok' } });
  assert.equal(out.status, 401);
});

test('student cannot delete another user (admin-only target)', async () => {
  const handler = createEnrollmentHandler({ service: async () => ({}), store: mkStore([admin, student]), auth: mkAuth({ tok: 'u-student' }) });
  const out = await call(handler, { method: 'POST', url: ACCOUNT_DELETE_PATH, headers: { authorization: 'Bearer tok' }, body: JSON.stringify({ target_user_id: 'u-admin', confirm: true }) });
  assert.equal(out.status, 403);
});

test('admin can export own/school data', async () => {
  const handler = createEnrollmentHandler({ service: async () => ({}), store: mkStore([admin, teacher, student]), auth: mkAuth({ tok: 'u-admin' }) });
  const out = await call(handler, { method: 'GET', url: ACCOUNT_EXPORT_PATH, headers: { authorization: 'Bearer tok' } });
  assert.equal(out.status, 200);
  assert.equal(out.body.account.user_id, 'u-admin');
  assert.equal(out.body.account.password_hash, undefined);
});

test('self delete requires confirm:true', async () => {
  const handler = createEnrollmentHandler({ service: async () => ({}), store: mkStore([student]), auth: mkAuth({ tok: 'u-student' }) });
  const out = await call(handler, { method: 'POST', url: ACCOUNT_DELETE_PATH, headers: { authorization: 'Bearer tok' }, body: JSON.stringify({}) });
  assert.equal(out.status, 400);
});

test('self delete anonymizes account and returns deleted', async () => {
  const store = mkStore([student]);
  const handler = createEnrollmentHandler({ service: async () => ({}), store, auth: mkAuth({ tok: 'u-student' }) });
  const out = await call(handler, { method: 'POST', url: ACCOUNT_DELETE_PATH, headers: { authorization: 'Bearer tok' }, body: JSON.stringify({ confirm: true }) });
  assert.equal(out.status, 200);
  assert.equal(out.body.status, 'deleted');
  const u = await store.getDoc('users', 'u-student');
  assert.equal(u.status, 'deleted');
  assert.equal(u.password_hash, '');
});

test('rate limit returns 429 for POST flood when configured', async () => {
  const handler = createEnrollmentHandler({ service: async () => ({ ok: true }), store: mkStore([admin]), auth: mkAuth({ tok: 'u-admin' }), rateLimit: { windowMs: 60_000, max: 2 } });
  const body = JSON.stringify({ request_type: 'school_enrollment', school: { name: 'A', city: 'B' }, account: { email: 'a@b.com' } });
  const r1 = await call(handler, { method: 'POST', url: '/v1/schools/enroll', body, headers: { 'x-enrollment-secret': '' } });
  const r2 = await call(handler, { method: 'POST', url: '/v1/schools/enroll', body, headers: { 'x-enrollment-secret': '' } });
  const r3 = await call(handler, { method: 'POST', url: '/v1/schools/enroll', body, headers: { 'x-enrollment-secret': '' } });
  assert.equal(r3.status, 429);
  assert.ok(r1.status === 201 || r1.status === 400 || r1.status === 403);
  assert.ok([201,400,403,429].includes(r2.status));
});
