import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkedStudentId, parentMayRecordFor } from '../app/parent-link.mjs';

test('parent linked to s1 may record tuition payment for own linked child', () => {
 assert.equal(parentMayRecordFor({ student_id: 's1', name: 'Ada' }, 's1'), true);
});

test('parent may NOT record tuition payment for a non-linked child', () => {
 assert.equal(parentMayRecordFor({ student_id: 's1', name: 'Ada' }, 's2'), false);
});

test('parent without linked child may NOT record', () => {
 assert.equal(parentMayRecordFor({ name: 'NoChild' }, 's1'), false);
});

test('no parent context (admin) may record for any student', () => {
 assert.equal(parentMayRecordFor(null, 's9'), true);
});

test('linkedStudentId extracts the linked child id', () => {
 assert.equal(linkedStudentId({ student_id: 's1' }), 's1');
 assert.equal(linkedStudentId({ name: 'NoChild' }), '');
});
