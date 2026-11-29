import { test } from 'node:test';
import assert from 'node:assert/strict';

// modern-web-guidance applied: plain ES-safe script; guard `window` (no SSR assumption);
// expose hooks on a namespaced window global like existing website-*.js modules.
// The client NEVER forwards caller-supplied `auth`; a trusted server (Firebase
// callable injecting verified context.auth) is the source of identity.

test('website-sms-grades exposes submitGrade/getGrades hooks that delegate to window.PedalionSmsApi', async () => {
  const calls = [];
  const fakeApi = {
    async submitGrade(...args) { calls.push(['submitGrade', ...args]); return { grade_id: 'g1', letter: 'B' }; },
    async getGrades(...args) { calls.push(['getGrades', ...args]); return { grades: [] }; },
  };

  globalThis.window = { PedalionSmsApi: fakeApi };

  await import('../website-sms-grades.js');

  const hook = globalThis.window.PedalionSmsGrades;
  assert.ok(hook, 'window.PedalionSmsGrades should be exposed');

  const saved = await hook.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 85 });
  assert.deepEqual(saved, { grade_id: 'g1', letter: 'B' });

  const view = await hook.getGrades({ student_id: 's1' });
  assert.deepEqual(view, { grades: [] });

  // no client-supplied auth forwarded; single data/filters argument only
  assert.deepEqual(calls[0], ['submitGrade', { student_id: 's1', class_id: 'c7', score_percent: 85 }]);
  assert.deepEqual(calls[1], ['getGrades', { student_id: 's1' }]);
});

test('hooks pass empty inputs through; no client auth is forwarded', async () => {
  const calls = [];
  const win = globalThis.window; // module already attached hooks
  win.PedalionSmsApi = {
    async submitGrade(...args) { calls.push(['submitGrade', ...args]); return {}; },
    async getGrades(...args) { calls.push(['getGrades', ...args]); return { grades: [] }; },
  };
  win.PedalionSmsAuth = { auth: { uid: 't1' } }; // must be ignored

  const hook = win.PedalionSmsGrades;

  await hook.submitGrade({ student_id: 's1', class_id: 'c7', score_percent: 70 });
  await hook.getGrades(undefined);

  assert.deepEqual(calls[0], ['submitGrade', { student_id: 's1', class_id: 'c7', score_percent: 70 }]);
  assert.deepEqual(calls[1], ['getGrades', {}]); // undefined filters -> {}; no auth forwarded
  assert.equal(calls.length, 2);
});
