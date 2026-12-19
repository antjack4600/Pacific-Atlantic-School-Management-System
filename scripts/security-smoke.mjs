#!/usr/bin/env node
// Local security smoke/DAST-lite checks against enrollment handler (no external network).
import http from 'node:http';
import { createEnrollmentHandler } from '../app/enrollment-http.mjs';

const store = {
  async list() { return []; },
  async getDoc() { return null; },
  async addDoc() { return { id: 'x' }; },
  async runTransaction(fn) { return fn({ get: async ()=>null, list: async()=>[], update: async()=>{} }); },
};
const auth = { verifyIdToken: async () => { throw new Error('bad'); } };
const handler = createEnrollmentHandler({ service: async () => ({ ok: true }), store, auth, rateLimit: { windowMs: 60000, max: 100 }, corsOrigin: 'https://example.test' });
const server = http.createServer(handler);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

async function req(method, path, body, headers={}) {
  const r = await fetch(base+path, { method, headers: { 'content-type':'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, headers: Object.fromEntries(r.headers.entries()), text: await r.text() };
}

const checks = [];
function ok(name, cond, detail='') { checks.push({name, pass: !!cond, detail}); console.log(`${cond?'PASS':'FAIL'} ${name}${detail?` — ${detail}`:''}`); }

const unauth = await req('GET','/v1/account/export');
ok('unauth export blocked', unauth.status === 401, `status=${unauth.status}`);
const badMethod = await req('PUT','/v1/schools/enroll','{}');
ok('bad method blocked', badMethod.status === 405, `status=${badMethod.status}`);
const big = await req('POST','/v1/schools/enroll', { pad: 'x'.repeat(2_000_000) });
ok('oversized body blocked', [400,413,429].includes(big.status), `status=${big.status}`);
const traversal = await req('GET','/../../etc/passwd');
ok('path traversal not served', traversal.status === 404, `status=${traversal.status}`);
const badJson = await fetch(base+'/v1/schools/enroll', { method:'POST', headers:{'content-type':'application/json'}, body:'{bad' });
ok('bad JSON blocked', badJson.status === 400, `status=${badJson.status}`);
const noauthz = await req('POST','/v1/account/delete',{});
ok('delete unauth blocked', noauthz.status === 401, `status=${noauthz.status}`);

server.close();
const failed = checks.filter(c=>!c.pass);
console.log(`\n${checks.length-failed.length}/${checks.length} passed`);
process.exit(failed.length?1:0);
