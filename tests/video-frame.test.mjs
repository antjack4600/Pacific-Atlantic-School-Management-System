import test from 'node:test';
import assert from 'node:assert/strict';
import { extractVideoFrameTimes } from '../app/scantron/video-frame.mjs';

test('extractVideoFrameTimes returns evenly spaced sample times within duration', () => {
  assert.deepEqual(extractVideoFrameTimes(10, 5).map((n) => Number(n.toFixed(2))), [0.5, 2.75, 5, 7.25, 9.5]);
});

test('extractVideoFrameTimes clamps to at least one frame and handles short clips', () => {
  assert.deepEqual(extractVideoFrameTimes(0, 5), [0]);
  assert.equal(extractVideoFrameTimes(2, 1).length, 1);
});
