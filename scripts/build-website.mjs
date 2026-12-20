#!/usr/bin/env node
// Build a deployable, self-contained website into dist/.
//
// The website imports shared modules from app/ (e.g. ../app/school-accounts.mjs),
// which only resolves when the repo root is served. This script copies:
//   website/*  -> dist/website/*
//   app/school-*.mjs, app/identity-registry.mjs, app/enrollment-http.mjs,
//   app/school-enrollment-service.mjs, app/school-dashboard.mjs -> dist/app/
// so the relative imports keep working with only dist/ served.
//
//   node scripts/build-website.mjs
//   firebase emulators:start --only hosting      (or any static server on dist/)

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');

const SHARED_APP_MODULES = [
  'school-accounts.mjs',
  'school-enrollment-import.mjs',
  'school-auth.mjs',
  'identity-registry.mjs',
  'school-enrollment-service.mjs',
  'school-dashboard.mjs',
  'enrollment-http.mjs',
];

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'vendor' || entry.name === 'assets') copyDir(src, dst);
      else copyDir(src, dst);
    } else if (entry.isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
copyDir(path.join(ROOT, 'website'), path.join(DIST, 'website'));
fs.mkdirSync(path.join(DIST, 'app'), { recursive: true });
for (const name of SHARED_APP_MODULES) fs.copyFileSync(path.join(ROOT, 'app', name), path.join(DIST, 'app', name));

// Optional deployment endpoint: bake it into the copied config (never a secret).
const endpoint = process.env.PASMS_ENROLL_ENDPOINT || '';
const apiBase = process.env.PASMS_API_BASE || (endpoint ? new URL(endpoint).origin : '');
if (endpoint || apiBase) {
  fs.writeFileSync(path.join(DIST, 'website', 'enroll-config.js'),
    `// Generated for deployment ${new Date().toISOString()}
` +
    `window.PASMS_ENROLL_ENDPOINT = ${JSON.stringify(endpoint)};
` +
    `window.PASMS_API_BASE = ${JSON.stringify(apiBase)};
`);
  console.log(`enrollment endpoint baked in: ${endpoint || '(none)'} | api base: ${apiBase || '(none)'}`);
}

// Firebase Auth is a public web config (the API key is not a secret), but the
// repo keeps it out of git: bake it into dist/ at deploy time from the env.
const authKey = process.env.PASMS_AUTH_API_KEY || '';
const authUrl = process.env.PASMS_AUTH_URL || '';
if (authKey || authUrl) {
  fs.writeFileSync(path.join(DIST, 'website', 'auth-config.js'),
    `// Generated for deployment ${new Date().toISOString()}
` +
    (authUrl ? `window.PASMS_AUTH_URL = ${JSON.stringify(authUrl)};
` : '') +
    (authKey ? `window.PASMS_AUTH_API_KEY = ${JSON.stringify(authKey)};
` : ''));
  console.log('auth config baked in (values not printed)');
}

const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full); else files.push(path.relative(DIST, full));
  }
})(DIST);
console.log(`built dist/ with ${files.length} files`);
