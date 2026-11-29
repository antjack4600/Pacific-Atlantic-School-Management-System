import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeFromPercent, aggregatePercent } from '../sms/grading.mjs';

test('fail below 70', () => {
  const g = gradeFromPercent(69);
  assert.equal(g.passed, false);
  assert.equal(g.letter, 'F');
  assert.equal(g.level, 'F');
});

test('C band 70-79', () => {
  assert.equal(gradeFromPercent(70).letter, 'C');
  assert.equal(gradeFromPercent(79).letter, 'C');
  assert.equal(gradeFromPercent(70).passed, true);
  assert.equal(gradeFromPercent(79.9).letter, 'C');
});

test('B band 80-89', () => {
  assert.equal(gradeFromPercent(80).letter, 'B');
  assert.equal(gradeFromPercent(89).letter, 'B');
  assert.equal(gradeFromPercent(89.9).letter, 'B');
});

test('A band 90-100', () => {
  assert.equal(gradeFromPercent(90).letter, 'A');
  assert.equal(gradeFromPercent(100).letter, 'A');
});

test('level mirrors the letter band for every band', () => {
  for (const percent of [0, 69, 70, 79, 80, 89, 90, 100]) {
    const g = gradeFromPercent(percent);
    assert.equal(g.level, g.letter);
  }
});

test('rounds to one decimal before mapping bands', () => {
  // 69.95 -> 70.0 -> C, not F: the rounded value decides the band.
  assert.deepEqual(gradeFromPercent(69.95), { letter: 'C', passed: true, level: 'C' });
  // 69.94 -> 69.9 -> F.
  assert.equal(gradeFromPercent(69.94).letter, 'F');
  // 79.95 -> 80.0 -> B.
  assert.equal(gradeFromPercent(79.95).letter, 'B');
  // 89.95 -> 90.0 -> A.
  assert.equal(gradeFromPercent(89.95).letter, 'A');
  // 89.94 -> 89.9 -> B.
  assert.equal(gradeFromPercent(89.94).letter, 'B');
});

test('exact boundaries map to the higher band', () => {
  assert.equal(gradeFromPercent(69.9).letter, 'F');
  assert.equal(gradeFromPercent(70).letter, 'C');
  assert.equal(gradeFromPercent(79.9).letter, 'C');
  assert.equal(gradeFromPercent(80).letter, 'B');
  assert.equal(gradeFromPercent(89.9).letter, 'B');
  assert.equal(gradeFromPercent(90).letter, 'A');
});

test('aggregate averages scores', () => {
  assert.equal(aggregatePercent([70, 80, 90]), 80);
  assert.equal(aggregatePercent([70, 71]), 70.5);
});

test('aggregate rounds the mean to one decimal', () => {
  assert.equal(aggregatePercent([70, 71, 71]), 70.7);
  assert.equal(aggregatePercent([100, 89, 89]), 92.7);
  assert.equal(aggregatePercent([69.95, 69.95]), 70);
});

test('aggregate handles a single score', () => {
  assert.equal(aggregatePercent([88.5]), 88.5);
  assert.equal(aggregatePercent([0]), 0);
});

test('aggregate rejects an empty list', () => {
  assert.throws(() => aggregatePercent([]), /empty/i);
});

test('aggregate rejects non-numeric scores', () => {
  assert.throws(() => aggregatePercent([70, '80']), /number/i);
  assert.throws(() => aggregatePercent([70, NaN]), /number/i);
});

test('aggregate rejects scores outside 0-100', () => {
  assert.throws(() => aggregatePercent([70, 101]), /range|100/i);
  assert.throws(() => aggregatePercent([-1, 70]), /range|0/i);
});

test('gradeFromPercent rejects non-numeric or out-of-range percents', () => {
  assert.throws(() => gradeFromPercent('90'), /number/i);
  assert.throws(() => gradeFromPercent(NaN), /number/i);
  assert.throws(() => gradeFromPercent(-1), /range|0/i);
  assert.throws(() => gradeFromPercent(101), /range|100/i);
});
