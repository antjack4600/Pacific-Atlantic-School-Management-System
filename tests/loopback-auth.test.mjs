// Loopback sign-in receiver: one-shot callback, anti-CSRF state, timeout, close.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLoginUrl, startLoopbackReceiver } from '../app/loopback-auth.mjs';

test('buildLoginUrl adds the loopback redirect + state', () => {
  const url = new URL(buildLoginUrl('https://school.example.com/login.html', { redirectUri: 'http://127.0.0.1:1234/', state: 'n1' }));
  assert.equal(url.searchParams.get('redirect_uri'), 'http://127.0.0.1:1234/');
  assert.equal(url.searchParams.get('state'), 'n1');
});

test('receiver serves the callback page and resolves only on the matching state', async () => {
  const recv = await startLoopbackReceiver({ timeoutMs: 5000 });
  try {
    assert.match(recv.redirectUri, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    const page = await fetch(recv.redirectUri + 'callback');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /id_token/);

    const bad = await fetch(recv.redirectUri + 'token?state=wrong&id_token=abc', { method: 'POST' });
    assert.equal(bad.status, 403);
    const missing = await fetch(recv.redirectUri + `token?state=${recv.state}`, { method: 'POST' });
    assert.equal(missing.status, 400);

    const ok = await fetch(recv.redirectUri + `token?state=${recv.state}&id_token=abc123`, { method: 'POST' });
    assert.equal(ok.status, 204);
    assert.deepEqual(await recv.promise, { idToken: 'abc123' });
  } finally {
    recv.close();
  }
});

test('timeout rejects', async () => {
  const recv = await startLoopbackReceiver({ timeoutMs: 100 });
  await assert.rejects(() => recv.promise, /timed-out/);
});

test('close rejects a pending sign-in', async () => {
  const recv = await startLoopbackReceiver({ timeoutMs: 5000 });
  recv.close();
  await assert.rejects(() => recv.promise, /closed/);
});
