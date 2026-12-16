import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILE_FIELDS, validateProfile, mergeProfile } from '../app/profiles.mjs';

test('profile fields are exactly the documented no-secret fields', () => {
  assert.deepEqual(PROFILE_FIELDS, ['birthday', 'photo_url', 'birthplace', 'current_city', 'education', 'school_history', 'bio']);
});

test('valid profile values are trimmed and accepted', () => {
  const v = validateProfile({ birthday: '2010-05-01', photo_url: 'https://example.org/me.png', birthplace: ' Yangon ', current_city: 'Yangon', education: 'Grade 8', school_history: 'Stardom', bio: 'Hello' });
  assert.equal(v.ok, true);
  assert.equal(v.value.birthplace, 'Yangon');
});

test('profile validation rejects secrets and unknown fields', () => {
  for (const bad of [{ password: 'x' }, { api_key: 'x' }, { token: 'x' }, { favorite_color: 'red' }]) {
    const v = validateProfile(bad);
    assert.equal(v.ok, false);
    assert.match(v.errors[0], /unknown profile field/);
  }
});

test('profile validation checks types, birthday format and photo URL', () => {
  assert.equal(validateProfile({ birthday: '01/05/2010' }).ok, false);
  assert.equal(validateProfile({ birthday: '2010-05-01' }).ok, true);
  assert.equal(validateProfile({ photo_url: 'not a url' }).ok, false);
  assert.equal(validateProfile({ photo_url: 'https://example.org/a.png' }).ok, true);
  assert.equal(validateProfile({ bio: 42 }).ok, false);
  assert.equal(validateProfile({ bio: 'x'.repeat(2001) }).ok, false);
});

test('mergeProfile keeps existing values and stamps updated_at', () => {
  const out = mergeProfile({ bio: 'old', birthday: '2010-05-01' }, { bio: 'new' });
  assert.equal(out.ok, true);
  assert.equal(out.profile.bio, 'new');
  assert.equal(out.profile.birthday, '2010-05-01');
  assert.equal(typeof out.profile.updated_at, 'string');
  const bad = mergeProfile({ bio: 'old' }, { password: 'x' });
  assert.equal(bad.ok, false);
  assert.equal(bad.profile.bio, 'old');
});
