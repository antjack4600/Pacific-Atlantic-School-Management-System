#!/usr/bin/env node
// Pacific Atlantic School Management System — local enrollment server.
//
// Development/demo server for the website enrollment page. It stores data in a
// local JSON file (mode 600, password hashes only) and never touches production.
//
//   node app/enrollment-server.mjs [--port 8787] [--data enrollment-local.json] [--cors http://127.0.0.1:8123]
//
// Then point the website at it (website/enroll-config.js):
//   window.PASMS_ENROLL_ENDPOINT = 'http://127.0.0.1:8787/v1/schools/enroll';

import http from 'node:http';
import * as nodeCrypto from 'node:crypto';
import { enrollSchool, createFileStore } from './school-enrollment-service.mjs';
import { configureCrypto } from './school-accounts.mjs';
import { createEnrollmentHandler, ENROLL_PATH } from './enrollment-http.mjs';

configureCrypto(nodeCrypto); // Node entry injects crypto; the modules stay browser-safe.

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };

const port = Number(opt('--port', process.env.PORT || 8787));
const dataPath = opt('--data', process.env.PASMS_ENROLL_DATA || 'enrollment-local.json');
const corsOrigin = opt('--cors', process.env.PASMS_ENROLL_CORS || '*');

const store = createFileStore(dataPath);
const server = http.createServer(createEnrollmentHandler({
  service: (payload) => enrollSchool(payload, { store }),
  corsOrigin,
}));

server.listen(port, '127.0.0.1', () => {
  console.log(`PASMS enrollment server: http://127.0.0.1:${port}${ENROLL_PATH}`);
  console.log(`data file: ${dataPath} (local only; no production writes)`);
});
