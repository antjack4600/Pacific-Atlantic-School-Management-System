import test from 'node:test';
import assert from 'node:assert/strict';
import { mapScantronReadingToQuestion } from '../app/scantron/scantron-review.mjs';

test('mapScantronReadingToQuestion marks certain marked answer correct/incorrect', () => {
  const correct = mapScantronReadingToQuestion({ bubble: 'A', status: 'marked', confidence: 0.9 }, 'A', 20);
  assert.equal(correct.correct, true);
  assert.equal(correct.needsReview, false);
  const wrong = mapScantronReadingToQuestion({ bubble: 'B', status: 'marked', confidence: 0.9 }, 'A', 20);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.points, 0);
});

test('mapScantronReadingToQuestion flags uncertain for review (no silent auto-grade)', () => {
  const r = mapScantronReadingToQuestion({ bubble: null, status: 'uncertain', confidence: 0 }, 'A', 20);
  assert.equal(r.needsReview, true);
  assert.equal(r.studentBubble, '__unreviewed__');
  assert.equal(r.correct, false);
});
