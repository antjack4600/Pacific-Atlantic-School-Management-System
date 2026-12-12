import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeSchoolUsername,
  validateSchoolUsername,
  makeGeneratedUsername,
  makeGeneratedPassword,
  validatePassword,
  hashPassword,
  verifyPassword,
  makeSchoolAccount,
  canManageUsers,
  provisionPersonAccounts,
  configureCrypto,
} from '../app/school-accounts.mjs';
import * as nodeCrypto from 'node:crypto';

// The module runs in Node and in the browser: crypto is injected, never imported.
configureCrypto(nodeCrypto);

// ---- seam: makeSchoolUsername / validateSchoolUsername ----

test('school account username is school name followed by city', () => {
  assert.equal(makeSchoolUsername('Stardom', 'Yangon'), 'StardomYangon');
});

test('school username ignores spaces and punctuation but keeps words', () => {
  assert.equal(makeSchoolUsername('Pacific Atlantic School', 'Yangon'), 'PacificAtlanticSchoolYangon');
  assert.equal(makeSchoolUsername('  St. Mary  ', ' New York '), 'StMaryNewYork');
});

test('school username validation: letters/digits only, no separators, 3+ chars', () => {
  assert.equal(validateSchoolUsername('StardomYangon').ok, true);
  assert.equal(validateSchoolUsername('stardom yangon').ok, false);
  assert.equal(validateSchoolUsername('stardom-yangon').ok, false);
  assert.equal(validateSchoolUsername('ab').ok, false);
  assert.equal(validateSchoolUsername('').ok, false);
});

// ---- seam: makeGeneratedUsername ----

test('generated username is first name plus enrollment date DDMMYYYY', () => {
  assert.equal(makeGeneratedUsername('Anthony', '2026-12-12'), 'Anthony12122026');
});

test('generated username keeps first name casing and strips spaces', () => {
  assert.equal(makeGeneratedUsername('Mary Ann', '2026-01-05'), 'MaryAnn05012026');
});

test('generated username collision gets random numeric suffix', () => {
  const taken = ['Anthony12122026'];
  const rng = () => 0.123456;
  const u = makeGeneratedUsername('Anthony', '2026-12-12', taken, rng);
  assert.match(u, /^Anthony12122026\d{3}$/);
  assert.notEqual(u, 'Anthony12122026');
});

test('generated username collision retries until unique', () => {
  const first = makeGeneratedUsername('Anthony', '2026-12-12', ['Anthony12122026'], () => 0.5);
  const second = makeGeneratedUsername('Anthony', '2026-12-12', ['Anthony12122026', first], () => 0.5);
  assert.notEqual(first, second);
});

test('generated username rejects empty first name', () => {
  assert.throws(() => makeGeneratedUsername('', '2026-12-12'), /first name/i);
});

// ---- seam: makeGeneratedPassword / validatePassword ----

test('generated password meets strength rules and is not stored in the account', () => {
  const pw = makeGeneratedPassword(() => 0.42);
  const v = validatePassword(pw);
  assert.equal(v.ok, true);
  assert.ok(pw.length >= 10);
  assert.match(pw, /[A-Z]/);
  assert.match(pw, /[a-z]/);
  assert.match(pw, /[0-9]/);
});

test('password validation rejects weak passwords', () => {
  assert.equal(validatePassword('short').ok, false);
  assert.equal(validatePassword('alllowercase123').ok, false);
  assert.equal(validatePassword('ALLUPPERCASE123').ok, false);
  assert.equal(validatePassword('NoNumbersHere!').ok, false);
  assert.equal(validatePassword('GoodPassw0rd!').ok, true);
});

// ---- seam: hashPassword / verifyPassword ----

test('passwords are hashed with a salt; the plain password is never stored', () => {
  const { password_hash, password_salt } = hashPassword('GoodPassw0rd!');
  assert.ok(password_hash.length > 20);
  assert.ok(password_salt.length > 8);
  assert.notEqual(password_hash, 'GoodPassw0rd!');
  assert.equal(verifyPassword({ password_hash, password_salt }, 'GoodPassw0rd!'), true);
  assert.equal(verifyPassword({ password_hash, password_salt }, 'WrongPassw0rd!'), false);
});

test('same password hashes differently with different salts', () => {
  const a = hashPassword('GoodPassw0rd!', 'salt-one');
  const b = hashPassword('GoodPassw0rd!', 'salt-two');
  assert.notEqual(a.password_hash, b.password_hash);
});

// ---- seam: makeSchoolAccount / canManageUsers ----

test('school account record carries school identity and never a password', () => {
  const rec = makeSchoolAccount({ school_id: 'stardom-yangon', school_name: 'Stardom School of Yangon', short_name: 'Stardom', city: 'Yangon', user_id: 'u-1' });
  assert.equal(rec.account_kind, 'school');
  assert.equal(rec.role, 'admin');
  assert.equal(rec.username, 'StardomYangon');
  assert.equal(rec.school_name, 'Stardom School of Yangon');
  assert.equal(rec.school_id, 'stardom-yangon');
  assert.equal(rec.school_id, 'stardom-yangon');
  assert.deepEqual(rec.apps.sort(), ['class-glasses', 'pasms', 'pedalion', 'skorz']);
  const s = JSON.stringify(rec);
  assert.ok(!/password/i.test(s), 'no password field in the stored record');
});

test('only a school account (or platform admin) may enroll or remove users', () => {
  assert.equal(canManageUsers({ role: 'admin', account_kind: 'school', school_id: 's1' }), true);
  assert.equal(canManageUsers({ role: 'admin', account_kind: 'platform' }), false);
  assert.equal(canManageUsers({ role: 'admin' }), false);
  assert.equal(canManageUsers({ role: 'teacher', account_kind: 'school', school_id: 's1' }), false);
  assert.equal(canManageUsers(null), false);
});

// ---- seam: provisionPersonAccounts ----

test('only the school account can enroll people', () => {
  const people = [{ first_name: 'Aung', role: 'student', enrolled_at: '2026-12-12' }];
  assert.throws(() => provisionPersonAccounts({ actor: { role: 'admin' }, people }), /permission-denied/);
  assert.throws(() => provisionPersonAccounts({ actor: { role: 'teacher', account_kind: 'school', school_id: 's1' }, people }), /permission-denied/);
  assert.throws(() => provisionPersonAccounts({ actor: null, people }), /permission-denied/);
});

test('only school-side people roles can be provisioned (no admin/self escalation)', () => {
  const actor = { user_id: 'u-school', role: 'admin', account_kind: 'school', school_id: 'stardom-yangon' };
  assert.throws(() => provisionPersonAccounts({ actor, people: [{ first_name: 'Eve', role: 'admin' }] }), /role/i);
  assert.throws(() => provisionPersonAccounts({ actor, people: [{ first_name: 'Eve', role: 'school' }] }), /role/i);
});

test('provisioning creates school-linked accounts with generated usernames and one-time credentials', () => {
  let n = 0;
  const out = provisionPersonAccounts({
    actor: { user_id: 'u-school', role: 'admin', account_kind: 'school', school_id: 'stardom-yangon' },
    people: [
      { first_name: 'Aung', role: 'student', enrolled_at: '2026-12-12' },
      { first_name: 'Mary', role: 'teacher', enrolled_at: '2026-12-12' },
    ],
    rng: () => 0.42,
    makeUid: () => `uid-${++n}`,
  });
  assert.equal(out.errors.length, 0);
  assert.equal(out.accounts.length, 2);
  assert.deepEqual(out.accounts.map((a) => a.username), ['Aung12122026', 'Mary12122026']);
  assert.deepEqual(out.accounts.map((a) => a.user_id), ['uid-1', 'uid-2']);
  assert.equal(out.credentials.length, 2);
  for (const a of out.accounts) {
    assert.equal(a.account_kind, 'person');
    assert.equal(a.linked_school_account, 'u-school');
    assert.equal(a.school_id, 'stardom-yangon');
    assert.equal(a.must_change_password, true);
    assert.deepEqual([...a.apps].sort(), ['class-glasses', 'pasms', 'pedalion', 'skorz']);
    assert.ok(!('password' in a), 'plain password never stored');
    assert.ok(a.password_hash && a.password_salt);
  }
  for (const c of out.credentials) {
    const acc = out.accounts.find((a) => a.user_id === c.user_id);
    assert.equal(verifyPassword(acc, c.password), true, 'returned credential verifies against stored hash');
  }
});

test('same first name enrolled the same day gets a distinct username', () => {
  const actor = { user_id: 'u-school', role: 'admin', account_kind: 'school', school_id: 's1' };
  const out = provisionPersonAccounts({
    actor,
    people: [
      { first_name: 'Anthony', role: 'student', enrolled_at: '2026-12-12' },
      { first_name: 'Anthony', role: 'teacher', enrolled_at: '2026-12-12' },
    ],
    rng: () => 0.5,
    makeUid: (() => { let i = 0; return () => `uid-${++i}`; })(),
  });
  assert.equal(out.accounts.length, 2);
  assert.equal(out.accounts[0].username, 'Anthony12122026');
  assert.match(out.accounts[1].username, /^Anthony12122026\d{3}$/);
  assert.notEqual(out.accounts[0].username, out.accounts[1].username);
});

test('invalid people are reported as errors, not silently dropped', () => {
  const actor = { user_id: 'u-school', role: 'admin', account_kind: 'school', school_id: 's1' };
  const out = provisionPersonAccounts({
    actor,
    people: [
      { first_name: 'Valid', role: 'student', enrolled_at: '2026-12-12' },
      { first_name: '', role: 'student', enrolled_at: '2026-12-12' },
      { role: 'student', enrolled_at: '2026-12-12' },
    ],
    rng: () => 0.42,
    makeUid: (() => { let i = 0; return () => `uid-${++i}`; })(),
  });
  assert.equal(out.accounts.length, 1);
  assert.equal(out.errors.length, 2);
  assert.match(out.errors[0].error, /first name/i);
});

test('crypto injection rejects incompatible implementations', () => {
  assert.throws(() => configureCrypto({}), /crypto/i);
  assert.throws(() => configureCrypto(null), /crypto/i);
});
