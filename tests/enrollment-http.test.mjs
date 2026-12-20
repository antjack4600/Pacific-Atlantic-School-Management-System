import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import * as nodeCrypto from 'node:crypto';
import { createEnrollmentHandler } from '../app/enrollment-http.mjs';
import { enrollSchool, createMemoryStore } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordGrade } from '../app/gradebook-service.mjs';

configureCrypto(nodeCrypto);

const payload = () => ({
  request_type: 'school_enrollment',
  school: { name: 'Stardom', city: 'Yangon' },
  account: { password: 'GoodPassw0rd!' },
  teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
  classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
  students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }],
});

async function withServer(fn) {
  const store = createMemoryStore();
  let n = 0;
  const service = (p) => enrollSchool(p, { store, rng: () => 0.42, makeUid: () => `uid-${++n}` });
  const server = http.createServer(createEnrollmentHandler({ service, corsOrigin: 'http://127.0.0.1:8123' }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { return await fn(base, store); } finally { await new Promise((r) => server.close(r)); }
}

const post = (base, body, path = '/v1/schools/enroll') => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('POST /v1/schools/enroll returns 201 with the enrollment result and one-time credentials', async () => {
  await withServer(async (base, store) => {
    const res = await post(base, payload());
    assert.equal(res.status, 201);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://127.0.0.1:8123');
    const body = await res.json();
    assert.equal(body.status, 'enrolled');
    assert.equal(body.school_username, 'StardomYangon');
    assert.ok(Array.isArray(body.credentials) && body.credentials.length === 2);
    assert.ok(!JSON.stringify(body).includes('GoodPassw0rd!'), 'the school password is never echoed');
    assert.equal((await store.findUserByUsername('StardomYangon'))?.account_kind, 'school');
  });
});

test('invalid JSON and invalid payloads are 400', async () => {
  await withServer(async (base) => {
    assert.equal((await post(base, '{not json')).status, 400);
    const bad = payload(); bad.school.name = '';
    assert.equal((await post(base, bad)).status, 400);
  });
});

test('duplicate school is 409', async () => {
  await withServer(async (base) => {
    assert.equal((await post(base, payload())).status, 201);
    assert.equal((await post(base, payload())).status, 409);
  });
});

test('wrong method is 405, unknown route is 404, preflight is 204 with CORS', async () => {
  await withServer(async (base) => {
    assert.equal((await fetch(base + '/v1/schools/enroll')).status, 405);
    assert.equal((await post(base, payload(), '/nope')).status, 404);
    const pre = await fetch(base + '/v1/schools/enroll', { method: 'OPTIONS', headers: { origin: 'http://127.0.0.1:8123' } });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), 'http://127.0.0.1:8123');
    assert.match(pre.headers.get('access-control-allow-methods'), /POST/);
  });
});

test('oversized bodies are rejected with 413', async () => {
  await withServer(async (base) => {
    const big = JSON.stringify({ ...payload(), pad: 'x'.repeat(2000) });
    const server = http.createServer(createEnrollmentHandler({ service: () => ({ status: 'enrolled' }), maxBodyBytes: 500 }));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const res = await fetch(`http://127.0.0.1:${server.address().port}/v1/schools/enroll`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: big });
      assert.equal(res.status, 413);
    } finally { await new Promise((r) => server.close(r)); }
  });
});

// ---- authenticated school API ----

async function withSchoolApi(fn) {
  const store = createMemoryStore();
  let n = 0;
  const service = (p) => enrollSchool(p, { store, rng: () => 0.42, makeUid: () => `uid-${++n}` });
  const auth = {
    verifyIdToken: async (t) => {
      const m = String(t).match(/^uid:(.+)$/);
      if (!m) throw new Error('invalid token');
      return { uid: m[1] };
    },
    updateUser: async () => {},
  };
  const server = http.createServer(createEnrollmentHandler({ service, corsOrigin: 'http://127.0.0.1:8123', store, auth }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { return await fn(base, store); } finally { await new Promise((r) => server.close(r)); }
}

const authGet = (base, path, token) => fetch(base + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
const authPost = (base, path, token, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

test('GET /v1/schools/summary requires a bearer token and returns the school summary', async () => {
  await withSchoolApi(async (base, store) => {
    assert.equal((await authGet(base, '/v1/schools/summary')).status, 401);
    assert.equal((await authGet(base, '/v1/schools/summary', 'bad-token')).status, 401);
    const enrolled = await post(base, payload());
    assert.equal(enrolled.status, 201);
    const school = await store.findUserByUsername('StardomYangon');
    const res = await authGet(base, '/v1/schools/summary', `uid:${school.user_id}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.counts, { teachers: 1, classes: 1, students: 1 });
    assert.ok(!JSON.stringify(body).includes('password'));
  });
});

test('POST /v1/accounts/credentials: school account changes a person credential; teacher gets 403; conflict 409', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const teacher = (await store.listUsers('teacher'))[0];
    const ok = await authPost(base, '/v1/accounts/credentials', `uid:${school.user_id}`, { target_user_id: teacher.user_id, new_username: 'ThuzarMath', new_password: 'AnotherPassw0rd!' });
    assert.equal(ok.status, 200);
    assert.equal((await store.getDoc('users', teacher.user_id)).username, 'ThuzarMath');
    const forbidden = await authPost(base, '/v1/accounts/credentials', `uid:${teacher.user_id}`, { target_user_id: teacher.user_id, new_username: 'Other1', new_password: 'AnotherPassw0rd!' });
    assert.equal(forbidden.status, 403);
    const conflict = await authPost(base, '/v1/accounts/credentials', `uid:${school.user_id}`, { target_user_id: teacher.user_id, new_username: school.username, new_password: 'AnotherPassw0rd!' });
    assert.equal(conflict.status, 409);
  });
});

test('GET/POST /v1/profile: signed-in only, updates profile fields and never identity', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    assert.equal((await authGet(base, '/v1/profile')).status, 401);
    const empty = await authGet(base, '/v1/profile', `uid:${school.user_id}`);
    assert.equal(empty.status, 200);
    assert.deepEqual(await empty.json(), { profile: {} });
    const save = await authPost(base, '/v1/profile', `uid:${school.user_id}`, { birthday: '2010-05-01', bio: 'Hello' });
    assert.equal(save.status, 200);
    const doc = await store.getDoc('users', school.user_id);
    assert.equal(doc.profile.bio, 'Hello');
    assert.equal(doc.role, 'admin');
    assert.equal(doc.username, 'StardomYangon');
    const loaded = await (await authGet(base, '/v1/profile', `uid:${school.user_id}`)).json();
    assert.equal(loaded.profile.birthday, '2010-05-01');
    assert.equal((await authPost(base, '/v1/profile', `uid:${school.user_id}`, { password: 'x' })).status, 400);
  });
});

// ---- protection: rate limit + enrollment secret ----

async function withPlainServer(handlerOpts, fn) {
  const server = http.createServer(createEnrollmentHandler({ service: () => ({ status: 'enrolled' }), ...handlerOpts }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { return await fn(base); } finally { await new Promise((r) => server.close(r)); }
}

test('rate limiting returns 429 after the limit; a spoofed x-forwarded-for does not reset it', async () => {
  await withPlainServer({ rateLimit: { windowMs: 60000, max: 2 } }, async (base) => {
    const call = (ip) => fetch(base + '/v1/schools/enroll', { method: 'POST', headers: { 'content-type': 'application/json', ...(ip ? { 'x-forwarded-for': ip } : {}) }, body: '{}' });
    assert.equal((await call('1.1.1.1')).status, 201);
    assert.equal((await call('1.1.1.1')).status, 201);
    const third = await call('1.1.1.1');
    assert.equal(third.status, 429);
    assert.ok(Number(third.headers.get('retry-after')) > 0);
    assert.equal((await call('2.2.2.2')).status, 429, 'a spoofed header does not get a fresh bucket');
  });
});

test('enrollment secret is required when configured', async () => {
  await withPlainServer({ enrollmentSecret: 'S3cret-Enroll!' }, async (base) => {
    const send = (secret) => fetch(base + '/v1/schools/enroll', { method: 'POST', headers: { 'content-type': 'application/json', ...(secret ? { 'x-enrollment-secret': secret } : {}) }, body: '{}' });
    assert.equal((await send(null)).status, 403);
    assert.equal((await send('wrong')).status, 403);
    assert.equal((await send('S3cret-Enroll!')).status, 201);
  });
});

test('no protection is applied when not configured', async () => {
  await withPlainServer({}, async (base) => {
    for (let i = 0; i < 5; i++) assert.equal((await post(base, payload())).status, 201);
  });
});

test('roster endpoints: school account adds/removes a student; teacher gets 403; no token 401', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const teacher = (await store.listUsers('teacher'))[0];
    const token = `uid:${school.user_id}`;
    assert.equal((await authPost(base, '/v1/roster/students', null, { name: 'X' })).status, 401);
    assert.equal((await authPost(base, '/v1/roster/students', `uid:${teacher.user_id}`, { name: 'X' })).status, 403);
    const add = await authPost(base, '/v1/roster/students', token, { name: 'Thiri Win', class_id: 'grade-1-kangaroo' });
    assert.equal(add.status, 201);
    const { student_id } = await add.json();
    const cls = await store.getDoc('classes', 'grade-1-kangaroo');
    assert.ok(cls.student_ids.includes(student_id));
    assert.equal((await authPost(base, '/v1/roster/students/remove', token, { student_id })).status, 200);
    assert.equal(await store.getDoc('students', student_id), null);
  });
});

test('gradebook endpoints: staff record/list grades; student sees own; student cannot record; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const student = (await store.listUsers('student'))[0];
    const token = `uid:${school.user_id}`;
    assert.equal((await authGet(base, '/v1/gradebook')).status, 401);
    const rec = await authPost(base, '/v1/gradebook/grades', token, { student_id: student.student_id, subject_id: 'math', score_percent: 85 });
    assert.equal(rec.status, 201);
    assert.equal((await rec.json()).letter, 'B');
    const list = await authGet(base, '/v1/gradebook', token);
    assert.equal(list.status, 200);
    assert.equal((await list.json()).grades.length, 1);
    const own = await authGet(base, '/v1/gradebook', `uid:${student.user_id}`);
    assert.equal((await own.json()).grades.length, 1);
    assert.equal((await authPost(base, '/v1/gradebook/grades', `uid:${student.user_id}`, { student_id: student.student_id, subject_id: 'math', score_percent: 90 })).status, 403);
  });
});

test('attendance endpoints: staff marks/lists; student sees own; student cannot mark; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const student = (await store.listUsers('student'))[0];
    const token = `uid:${school.user_id}`;
    assert.equal((await authGet(base, '/v1/attendance')).status, 401);
    const mark = await authPost(base, '/v1/attendance', token, { class_id: 'grade-1-kangaroo', student_id: student.student_id, status: 'present', date: '2026-12-13' });
    assert.equal(mark.status, 201);
    const list = await authGet(base, '/v1/attendance', token);
    assert.equal((await list.json()).attendance.length, 1);
    const own = await authGet(base, '/v1/attendance', `uid:${student.user_id}`);
    assert.equal((await own.json()).attendance.length, 1);
    assert.equal((await authPost(base, '/v1/attendance', `uid:${student.user_id}`, { class_id: 'grade-1-kangaroo', student_id: student.student_id, status: 'present', date: '2026-12-13' })).status, 403);
  });
});

test('messages endpoints: staff sends/lists; parent sees own; student reads but cannot send; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    const p = payload(); p.parents = [{ name: 'Daw Hla', student_id: 'STU-0001' }];
    await post(base, p);
    const school = await store.findUserByUsername('StardomYangon');
    const teacher = (await store.listUsers('teacher'))[0];
    const student = (await store.listUsers('student'))[0];
    const parent = (await store.listUsers('parent'))[0];
    assert.equal((await authGet(base, '/v1/messages')).status, 401);
    assert.equal((await authPost(base, '/v1/messages', null, { to_user_id: parent.user_id, body: 'x' })).status, 401);
    const sent = await authPost(base, '/v1/messages', `uid:${teacher.user_id}`, { to_user_id: parent.user_id, kind: 'parent', subject: 'Hello', body: 'Welcome', student_id: student.student_id });
    assert.equal(sent.status, 201);
    assert.equal((await sent.json()).from, teacher.user_id);
    assert.equal((await authPost(base, '/v1/messages', `uid:${teacher.user_id}`, { to_user_id: parent.user_id, body: '   ' })).status, 400);
    assert.equal((await (await authGet(base, '/v1/messages', `uid:${parent.user_id}`)).json()).messages.length, 1);
    assert.equal((await (await authGet(base, '/v1/messages', `uid:${student.user_id}`)).json()).messages.length, 0);
    assert.equal((await (await authGet(base, '/v1/messages', `uid:${school.user_id}`)).json()).messages.length, 1);
    assert.equal((await authPost(base, '/v1/messages', `uid:${student.user_id}`, { to_user_id: teacher.user_id, body: 'x' })).status, 403);
  });
});

test('finance endpoints: staff records/lists; student sees own; student cannot record; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const student = (await store.listUsers('student'))[0];
    assert.equal((await authGet(base, '/v1/finance')).status, 401);
    assert.equal((await authPost(base, '/v1/finance', `uid:${school.user_id}`, { student_id: student.student_id, amount: 100, type: 'charge', category: 'tuition' })).status, 201);
    assert.equal((await authPost(base, '/v1/finance', `uid:${school.user_id}`, { student_id: student.student_id, amount: 40, type: 'payment' })).status, 201);
    const list = await authGet(base, '/v1/finance', `uid:${school.user_id}`);
    assert.equal(list.status, 200);
    const body = await list.json();
    assert.equal(body.entries.length, 2);
    assert.equal(body.totals.balance, 60);
    assert.equal((await (await authGet(base, '/v1/finance', `uid:${student.user_id}`)).json()).entries.length, 2);
    assert.equal((await authPost(base, '/v1/finance', `uid:${student.user_id}`, { student_id: student.student_id, amount: 1 })).status, 403);
    assert.equal((await authPost(base, '/v1/finance', `uid:${school.user_id}`, { student_id: student.student_id, amount: 'x' })).status, 400);
  });
});

test('payroll endpoints: school records/lists; teacher sees own; teacher cannot record; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const teacher = (await store.listUsers('teacher'))[0];
    assert.equal((await authGet(base, '/v1/payroll')).status, 401);
    const rec = await authPost(base, '/v1/payroll', `uid:${school.user_id}`, { staff_id: teacher.user_id, pay_type: 'salary', base_amount: 500, period_label: 'Term 1' });
    assert.equal(rec.status, 201);
    assert.equal((await rec.json()).net_pay, 500);
    assert.equal((await (await authGet(base, '/v1/payroll', `uid:${school.user_id}`)).json()).payroll.length, 1);
    assert.equal((await (await authGet(base, '/v1/payroll', `uid:${teacher.user_id}`)).json()).payroll.length, 1);
    assert.equal((await authPost(base, '/v1/payroll', `uid:${teacher.user_id}`, { staff_id: teacher.user_id, base_amount: 10 })).status, 403);
  });
});

test('staff attendance endpoints: teacher checks in/out; school lists; student cannot; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const teacher = (await store.listUsers('teacher'))[0];
    const student = (await store.listUsers('student'))[0];
    assert.equal((await authGet(base, '/v1/staff-attendance')).status, 401);
    const inn = await authPost(base, '/v1/staff-attendance/check-in', `uid:${teacher.user_id}`, {});
    assert.equal(inn.status, 201);
    const { attendance_id } = await inn.json();
    assert.equal((await authPost(base, '/v1/staff-attendance/check-out', `uid:${teacher.user_id}`, { attendance_id })).status, 200);
    assert.equal((await (await authGet(base, '/v1/staff-attendance', `uid:${school.user_id}`)).json()).staff_attendance.length, 1);
    assert.equal((await authPost(base, '/v1/staff-attendance/check-in', `uid:${student.user_id}`, {})).status, 403);
  });
});

test('analytics endpoint: staff gets school breakdown; student gets own comparison; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const student = (await store.listUsers('student'))[0];
    assert.equal((await authGet(base, '/v1/analytics')).status, 401);
    await authPost(base, '/v1/gradebook/grades', `uid:${school.user_id}`, { student_id: student.student_id, subject_id: 'math', score_percent: 85 });
    const staff = await authGet(base, '/v1/analytics', `uid:${school.user_id}`);
    assert.equal(staff.status, 200);
    const sbody = await staff.json();
    assert.equal(sbody.role, 'school');
    assert.equal(sbody.school.average, 85);
    const own = await (await authGet(base, '/v1/analytics', `uid:${student.user_id}`)).json();
    assert.equal(own.role, 'student');
    assert.equal(own.me.average, 85);
  });
});

test('report card endpoint: staff builds for a student; student own only; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const student = (await store.listUsers('student'))[0];
    await authPost(base, '/v1/gradebook/grades', `uid:${school.user_id}`, { student_id: student.student_id, subject_id: 'math', score_percent: 80, term: 'Term 1' });
    assert.equal((await authGet(base, `/v1/report-card?student_id=${student.student_id}`)).status, 401);
    const res = await authGet(base, `/v1/report-card?student_id=${student.student_id}&term=Term%201`, `uid:${school.user_id}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.report_card.overall.accumulative_score_percent, 80);
    assert.ok(body.csv.includes('OVERALL'));
    assert.equal((await authGet(base, `/v1/report-card?student_id=${student.student_id}`, `uid:${student.user_id}`)).status, 200);
  });
});

test('export/import endpoints: CSV export, grades import, 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const student = (await store.listUsers('student'))[0];
    await authPost(base, '/v1/gradebook/grades', `uid:${school.user_id}`, { student_id: student.student_id, subject_id: 'math', score_percent: 80 });
    assert.equal((await authGet(base, '/v1/export?type=grades')).status, 401);
    const res = await authGet(base, '/v1/export?type=grades', `uid:${school.user_id}`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/csv/);
    const text = await res.text();
    assert.ok(text.startsWith('student_id,subject_id,term,score_percent'));
    assert.ok(text.includes(student.student_id));
    assert.equal((await authGet(base, '/v1/export?type=nope', `uid:${school.user_id}`)).status, 400);
    const imp = await authPost(base, '/v1/import/grades', `uid:${school.user_id}`, { csv: `student_id,subject_id,score_percent\r\n${student.student_id},english,70\r\n` });
    assert.equal(imp.status, 201);
    assert.equal((await imp.json()).imported, 1);
    assert.equal((await authPost(base, '/v1/import/grades', `uid:${student.user_id}`, { csv: 'student_id,subject_id,score_percent\nx,math,1\n' })).status, 403);
  });
});

test('onboarding endpoints: template CSV, preview dry-run, import creates staff; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const teacher = (await store.listUsers('teacher'))[0];
    assert.equal((await authGet(base, '/v1/onboarding/staff/template')).status, 401);
    const tpl = await authGet(base, '/v1/onboarding/staff/template', `uid:${school.user_id}`);
    assert.equal(tpl.status, 200);
    assert.match(tpl.headers.get('content-type'), /text\/csv/);
    assert.ok((await tpl.text()).startsWith('teacher_id,name'));
    assert.equal((await authPost(base, '/v1/onboarding/staff/preview', `uid:${teacher.user_id}`, { csv: 'name\nKo Ko\n' })).status, 403);
    const preview = await authPost(base, '/v1/onboarding/staff/preview', `uid:${school.user_id}`, { csv: 'name,subject_id\nKo Ko,math\n' });
    assert.equal(preview.status, 200);
    assert.equal((await preview.json()).valid, 1);
    const imp = await authPost(base, '/v1/onboarding/staff', `uid:${school.user_id}`, { csv: 'name,subject_id\nKo Ko,math\n' });
    assert.equal(imp.status, 201);
    const body = await imp.json();
    assert.equal(body.added, 1);
    assert.ok(body.credentials[0].username && body.credentials[0].password);
  });
});

test('a client-supplied actor in the body never overrides the authenticated actor', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    const student = (await store.listUsers('student'))[0];
    const forged = { role: 'admin', account_kind: 'school', school_id: school.school_id, user_id: school.user_id, username: school.username };
    const grade = await authPost(base, '/v1/gradebook/grades', `uid:${student.user_id}`, { actor: forged, student_id: student.student_id, subject_id: 'math', score_percent: 90 });
    assert.equal(grade.status, 403);
    assert.equal((await store.list('grades')).length, 0);
    const reset = await authPost(base, '/v1/accounts/credentials', `uid:${student.user_id}`, { actor: forged, target_user_id: school.user_id, new_username: 'Pwned1', new_password: 'AnotherPassw0rd!' });
    assert.equal(reset.status, 403);
    assert.equal((await store.getDoc('users', school.user_id)).username, school.username);
  });
});

test('POST /v1/account/password: signed-in user changes own password; wrong current 403; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    assert.equal((await authPost(base, '/v1/account/password', null, { current_password: 'x', new_password: 'NewGoodPassw0rd!' })).status, 401);
    assert.equal((await authPost(base, '/v1/account/password', `uid:${school.user_id}`, { current_password: 'wrong', new_password: 'NewGoodPassw0rd!' })).status, 403);
    assert.equal((await authPost(base, '/v1/account/password', `uid:${school.user_id}`, { current_password: 'GoodPassw0rd!', new_password: 'NewGoodPassw0rd!' })).status, 200);
  });
});

test('a suspended account token is unauthorized', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const teacher = (await store.listUsers('teacher'))[0];
    assert.equal((await authGet(base, '/v1/portal', `uid:${teacher.user_id}`)).status, 200);
    await store.runTransaction(async (tx) => { await tx.update('users', teacher.user_id, { status: 'suspended' }); });
    assert.equal((await authGet(base, '/v1/portal', `uid:${teacher.user_id}`)).status, 401);
  });
});

test('GET /v1/portal returns the role-scoped portal; 401 without token', async () => {
  await withSchoolApi(async (base, store) => {
    await post(base, payload());
    const school = await store.findUserByUsername('StardomYangon');
    assert.equal((await authGet(base, '/v1/portal')).status, 401);
    const res = await authGet(base, '/v1/portal', `uid:${school.user_id}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.role, 'school');
    assert.deepEqual(body.counts, { teachers: 1, classes: 1, students: 1 });
    assert.ok(!JSON.stringify(body).includes('password'));
  });
});

test('parent child scope comes from /parents, not a stale users.student_id', async () => {
  const store = createMemoryStore();
  let n = 0;
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }, { name: 'Thiri Win', class_id: 'grade-1-kangaroo' }],
    parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: () => `uid-${++n}` });
  const school = await store.findUserByUsername('StardomYangon');
  const parent = (await store.listUsers('parent'))[0];
  // stale/incorrect link on the users doc (e.g. an old admin edit)
  await store.runTransaction(async (tx) => { await tx.update('users', parent.user_id, { student_id: 'STU-0002' }); });
  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 90 });
  await recordGrade({ actor: school, store, student_id: 'STU-0002', subject_id: 'math', score_percent: 50 });

  const server = http.createServer(createEnrollmentHandler({
    service: async () => ({ status: 'stub' }),
    store,
    auth: { verifyIdToken: async (t) => ({ uid: t }) },
  }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const res = await fetch(base + '/v1/gradebook', { headers: { authorization: `Bearer ${parent.user_id}` } });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.grades.map((g) => g.student_id), ['STU-0001'], 'the /parents link wins over the stale users field');
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('cookie session: POST /v1/session sets an HttpOnly cookie that authenticates later requests', async () => {
  const store = createMemoryStore();
  await store.runTransaction(async (tx) => { await tx.put('users', 'u1', { user_id: 'u1', role: 'admin', account_kind: 'school', school_id: 'stardom-private-school-yangon', username: 'Stardom' }); });
  const auth = { verifyIdToken: async (t) => ({ uid: t, email: 'principal@school.edu', email_verified: true }) };
  await withPlainServer({ store, auth, sessionSecret: 'x'.repeat(32) }, async (base) => {
    const login = await fetch(base + '/v1/session', { method: 'POST', headers: { authorization: 'Bearer u1' } });
    assert.equal(login.status, 200);
    const setCookie = login.headers.get('set-cookie') || '';
    assert.match(setCookie, /pasms_session=/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    const cookie = setCookie.split(';')[0];

    const summary = await fetch(base + '/v1/schools/summary', { headers: { cookie } });
    assert.equal(summary.status, 200, 'the cookie authenticates without a Bearer token');

    const bad = await fetch(base + '/v1/schools/summary', { headers: { cookie: cookie.slice(0, -2) + 'xx' } });
    assert.equal(bad.status, 401, 'a tampered cookie is rejected');

    const out = await fetch(base + '/v1/session', { method: 'DELETE' });
    assert.equal(out.status, 200);
    assert.match(out.headers.get('set-cookie') || '', /Max-Age=0/);
  });
});

test('cookie session: an unconfirmed real email cannot open a session', async () => {
  const store = createMemoryStore();
  await store.runTransaction(async (tx) => { await tx.put('users', 'u2', { user_id: 'u2', role: 'admin', account_kind: 'school', school_id: 's1' }); });
  const auth = { verifyIdToken: async () => ({ uid: 'u2', email: 'principal@school.edu', email_verified: false }) };
  await withPlainServer({ store, auth, sessionSecret: 'x'.repeat(32) }, async (base) => {
    const res = await fetch(base + '/v1/session', { method: 'POST', headers: { authorization: 'Bearer u2' } });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error, 'email_unverified');
  });
});
