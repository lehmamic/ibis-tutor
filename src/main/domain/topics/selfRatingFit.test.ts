import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MIN_ANSWERS, selfRatingFits } from './selfRatingFit.ts';

const of = (right: number, total = 10) => ({ right, total });

test('too few answers say nothing about the self-rating', () => {
  assert.equal(selfRatingFits('known', of(0, MIN_ANSWERS - 1)), undefined);
  assert.equal(selfRatingFits('new', of(MIN_ANSWERS - 1, MIN_ANSWERS - 1)), undefined);
});

test('«kann ich» fits while most answers are right', () => {
  assert.equal(selfRatingFits('known', of(7)), true);
  assert.equal(selfRatingFits('known', of(6)), false);
});

test('«neu» stops fitting when almost every answer is right', () => {
  assert.equal(selfRatingFits('new', of(7)), true);
  assert.equal(selfRatingFits('new', of(8)), false);
});

test('«unsicher» fits in the middle only', () => {
  assert.equal(selfRatingFits('unsure', of(5)), true);
  assert.equal(selfRatingFits('unsure', of(8)), true);
  assert.equal(selfRatingFits('unsure', of(4)), false);
  assert.equal(selfRatingFits('unsure', of(9)), false);
});
