import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeCrypto from 'node:crypto';
import { createMemoryStore, enrollSchool } from '../app/school-enrollment-service.mjs';
import { configureCrypto } from '../app/school-accounts.mjs';
import { recordGrade } from '../app/gradebook-service.mjs';
import { getReportCard } from '../app/report-card-service.mjs';

configureCrypto(nodeCrypto);
const seq = () => { let n = 0; return () => `uid-${++n}`; };

async function seeded() {
  const store = createMemoryStore();
  await enrollSchool({
    school: { name: 'Stardom', city: 'Yangon' }, account: { password: 'GoodPassw0rd!' },
    teachers: [{ name: 'Thuzar', subject_hint: 'Math' }],
    classes: [{ name: 'Grade 1 Kangaroo', grade_level: 'Grade 1', homeroom_teacher: 'Thuzar' }],
    students: [{ name: 'Aung Min', class_id: 'grade-1-kangaroo' }, { name: 'Thiri Win', class_id: 'grade-1-kangaroo' }],
    parents: [{ name: 'Daw Hla', student_id: 'STU-0001' }],
  }, { store, rng: () => 0.42, makeUid: seq() });
  const school = await store.findUserByUsername('StardomYangon');
  const students = await store.listUsers('student');
  const parent = (await store.listUsers('parent'))[0];
  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 80, term: 'Term 1' });
  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'math', score_percent: 90, term: 'Term 1' });
  await recordGrade({ actor: school, store, student_id: 'STU-0001', subject_id: 'english', score_percent: 70, term: 'Term 2' });
  await recordGrade({ actor: school, store, student_id: 'STU-0002', subject_id: 'math', score_percent: 60, term: 'Term 1' });
  return { store, school, students, parent };
}

test('staff builds a report card: per-subject accumulative + overall from the single authority; term filter; CSV', async () => {
  const { store, school } = await seeded();
  const out = await getReportCard({ actor: school, store, student_id: 'STU-0001', term: 'Term 1' });
  const rc = out.report_card;
  assert.equal(rc.student_id, 'STU-0001');
  assert.equal(rc.term, 'Term 1');
  assert.equal(rc.subjects.length, 1);
  assert.equal(rc.subjects[0].subject_id, 'math');
  assert.equal(rc.subjects[0].accumulative_score_percent, 85);
  assert.equal(rc.subjects[0].letter, 'B');
  assert.equal(rc.overall.accumulative_score_percent, 85);
  assert.equal(rc.overall.letter, 'B');
  const all = (await getReportCard({ actor: school, store, student_id: 'STU-0001' })).report_card;
  assert.equal(all.subjects.length, 2);
  assert.ok(out.csv.startsWith('student_id,term,subject_id'));
  assert.ok(out.csv.includes('OVERALL'));
});

test('students and parents build only their own report card; other school and unknown student rejected', async () => {
  const { store, school, students, parent } = await seeded();
  assert.equal((await getReportCard({ actor: students[0], store, student_id: 'STU-0001' })).report_card.student_id, 'STU-0001');
  assert.equal((await getReportCard({ actor: parent, store, student_id: 'STU-0001' })).report_card.student_id, 'STU-0001');
  await assert.rejects(getReportCard({ actor: students[0], store, student_id: 'STU-0002' }), (e) => e.code === 'permission-denied');
  const other = { ...school, user_id: 'uid-x', school_id: 'other-school' };
  await assert.rejects(getReportCard({ actor: other, store, student_id: 'STU-0001' }), (e) => e.code === 'permission-denied');
  await assert.rejects(getReportCard({ actor: school, store, student_id: 'STU-9999' }), (e) => e.code === 'not-found');
  await assert.rejects(getReportCard({ actor: { role: 'teacher' }, store, student_id: 'STU-0001' }), (e) => e.code === 'permission-denied');
});
