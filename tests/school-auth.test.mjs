import test from 'node:test';
import assert from 'node:assert/strict';
import { schoolLoginEmail, validateSchoolLogin, SCHOOL_LOGIN_DOMAIN } from '../app/school-auth.mjs';

test('school username maps to a synthetic login email', () => {
  assert.equal(SCHOOL_LOGIN_DOMAIN, 'schools.pasms.local');
  assert.equal(schoolLoginEmail('StardomYangon'), 'stardomyangon@schools.pasms.local');
  assert.equal(schoolLoginEmail('  StardomYangon '), 'stardomyangon@schools.pasms.local');
});

test('schoolLoginEmail rejects empty or invalid usernames', () => {
  assert.throws(() => schoolLoginEmail(''), /username/i);
  assert.throws(() => schoolLoginEmail('bad user!'), /username/i);
  assert.throws(() => schoolLoginEmail(null), /username/i);
});

test('validateSchoolLogin checks username and password', () => {
  assert.equal(validateSchoolLogin({ username: 'StardomYangon', password: 'GoodPassw0rd!' }).ok, true);
  const bad = validateSchoolLogin({ username: '', password: '' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 2);
  assert.equal(validateSchoolLogin({ username: 'StardomYangon', password: 'short' }).ok, false);
});
