#!/usr/bin/env node
// Enroll a school from a collected review model (see collect-school-enrollment.mjs).
//
//   node scripts/enroll-from-review.mjs review.json --dry-run
//   node scripts/enroll-from-review.mjs review.json --data enrollment-local.json
//
// The password is read from PASMS_ENROLL_PASSWORD (never printed, never stored).
// Dry-run uses an in-memory store and prints only counts (no credentials).
import { readFile } from 'node:fs/promises';
import * as nodeCrypto from 'node:crypto';
import { reviewToEnrollmentPayload } from '../app/school-enrollment-import.mjs';
import { createFileStore, createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';

configureCrypto(nodeCrypto);

const args = process.argv.slice(2);
const reviewPath = args.find((a) => !a.startsWith('--'));
const dataIdx = args.indexOf('--data');
const dataPath = dataIdx >= 0 ? args[dataIdx + 1] : '';
const dryRun = args.includes('--dry-run') || !dataPath;
if (!reviewPath) {
  console.error('usage: node scripts/enroll-from-review.mjs <review.json> [--dry-run | --data <store.json>]');
  process.exit(2);
}
const password = process.env.PASMS_ENROLL_PASSWORD || '';
if (!password) {
  console.error('PASMS_ENROLL_PASSWORD is required (never logged).');
  process.exit(2);
}

const review = JSON.parse(await readFile(reviewPath, 'utf8'));
const payload = reviewToEnrollmentPayload(review, { password });
const store = dryRun ? createMemoryStore() : createFileStore(dataPath);

let n = 0;
const result = await enrollSchool(payload, { store, makeUid: () => `uid-${++n}` });
const summary = {
  mode: dryRun ? 'dry-run (memory store)' : `enrolled into ${dataPath}`,
  status: result.status,
  school: { name: result.records.school.name, city: result.records.school.city, school_id: result.school_id },
  school_username: result.school_username,
  counts: { ...result.counts, parents: result.records.parents.length, credentials: result.credentials.length },
  // credentials are intentionally NOT printed (one-time passwords)
};
console.log(JSON.stringify(summary, null, 2));
