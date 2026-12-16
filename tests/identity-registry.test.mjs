import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { IDENTITY_APPS, buildIdentity, syncIdentityLinks, getIdentityLinks } from '../app/identity-registry.mjs';

configureCrypto(nodeCrypto);

test('every account identity covers the whole ecosystem and carries no secrets', () => {
  const identity = buildIdentity({ user_id: 'u-1', username: 'StardomYangon', role: 'admin', account_kind: 'school', school_id: 'stardom-yangon', password_hash: 'x', password_salt: 'y' });
  assert.deepEqual(identity.apps.map((a) => a.app).sort(), [...IDENTITY_APPS].sort());
  assert.equal(identity.username, 'StardomYangon');
  assert.equal(identity.email, 'stardomyangon@schools.pasms.local');
  assert.equal(identity.school_id, 'stardom-yangon');
  const raw = JSON.stringify(identity);
  assert.ok(!/password/i.test(raw));
});

test('identity links are created once per app and never overwritten', async () => {
  const store = createMemoryStore();
  const account = { user_id: 'u-1', username: 'StardomYangon', role: 'admin', account_kind: 'school', school_id: 'stardom-yangon' };
  const first = await store.runTransaction((tx) => syncIdentityLinks(tx, [account], { now: () => '2026-12-13T00:00:00Z' }));
  assert.equal(first.created.length, IDENTITY_APPS.length);
  const second = await store.runTransaction((tx) => syncIdentityLinks(tx, [account], { now: () => '2026-12-13T00:00:00Z' }));
  assert.equal(second.created.length, 0);
  assert.equal(second.existing.length, IDENTITY_APPS.length);
  const links = await getIdentityLinks(store, 'StardomYangon');
  assert.deepEqual(links.map((l) => l.app).sort(), [...IDENTITY_APPS].sort());
  for (const l of links) { assert.equal(l.username, 'StardomYangon'); assert.equal(l.source_app, 'pasms'); }
});

test('enrolling a school registers ecosystem identity links for every account', async () => {
  const store = createMemoryStore();
  let n = 0;
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }],
  }, { store, rng: () => 0.42, makeUid: () => `uid-${++n}` });
  const links = await store.list('identity_links');
  // 1 school account + 1 teacher + 1 student, each linked to 4 apps
  assert.equal(links.length, 12);
  assert.equal(new Set(links.map((l) => l.app)).size, 4);
  assert.ok(links.every((l) => l.school_id === 'stardom-yangon'));
});
