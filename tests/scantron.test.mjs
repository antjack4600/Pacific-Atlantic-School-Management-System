import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyBubbleScores } from '../app/scantron/scantron.mjs';

test('classifyBubbleScores detects a clear mark', () => {
  const r = classifyBubbleScores([0.01, 0.02, 0.65, 0.01, 0.02]);
  assert.equal(r.status, 'marked');
  assert.equal(r.bubble, 'C');
});

test('classifyBubbleScores returns uncertain/blank for low-confidence input', () => {
  const blank = classifyBubbleScores([0.01, 0.01, 0.01, 0.01, 0.01]);
  assert.equal(blank.status, 'blank');
});
