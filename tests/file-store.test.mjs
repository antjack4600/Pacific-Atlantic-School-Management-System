import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as nodeCrypto from 'node:crypto';
import { createFileStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';

configureCrypto(nodeCrypto);
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pasms-fs-'));
const payload = () => ({
  school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
  teachers: [{ name: 'Thuzar' }],
  classes: [{ name: 'Grade 1', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
  students: [{ name: 'Aung Min', class_id: 'grade-1' }],
});

test('concurrent transactions are serialized: one enrollment wins, no lost writes', async () => {
  const file = path.join(dir(), 'store.json');
  const store = createFileStore(file);
  const [a, b] = await Promise.allSettled([
    enrollSchool(payload(), { store, rng: () => 0.42, makeUid: () => nodeCrypto.randomUUID() }),
    enrollSchool(payload(), { store, rng: () => 0.42, makeUid: () => nodeCrypto.randomUUID() }),
  ]);
  assert.equal([a, b].filter((r) => r.status === 'fulfilled').length, 1, 'exactly one wins');
  assert.equal([a, b].filter((r) => r.status === 'rejected').length, 1, 'the other gets a conflict');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(Object.keys(saved.users).length, 3, 'school + teacher + student: no write was lost');
  const winner = [a, b].find((r) => r.status === 'fulfilled').value;
  assert.ok(saved.users[winner.school_user_id], 'the winner credentials exist in the file');
});

test('a corrupt store file is never silently discarded', () => {
  const folder = dir();
  const file = path.join(folder, 'store.json');
  fs.writeFileSync(file, '{not json');
  assert.throws(() => createFileStore(file), /corrupt/);
  assert.equal(fs.readFileSync(file, 'utf8'), '{not json', 'original untouched');
  assert.ok(fs.readdirSync(folder).some((f) => f.includes('.corrupt-')), 'a copy of the bad file is kept');
});
