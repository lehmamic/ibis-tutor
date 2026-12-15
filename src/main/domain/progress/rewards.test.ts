import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answerStars, MAX_SESSION_STARS, rewardOf, STARS } from './rewards.ts';

test('a right answer gives few stars, fewer on the second try, a mistake none', () => {
  assert.deepEqual([1, 2, 3, 0].map(answerStars), [STARS.firstTry, STARS.secondTry, 0, 0]);
  assert.ok(STARS.firstTry > STARS.secondTry && STARS.secondTry > 0);
});

test('every kind of progress gives clearly more than a right answer', () => {
  for (const kind of ['boxUp', 'secure', 'topic', 'block', 'step'] as const)
    assert.ok(STARS[kind] >= 10 * STARS.firstTry, `${kind} gives ${STARS[kind]}`);
});

test('the reward lists what brought the stars and adds them up', () => {
  const reward = rewardOf({
    firstTry: 7,
    secondTry: 2,
    progress: { boxMoves: 3, newlySecure: 1, securedTopics: 0 },
    overcomeBlocks: 1,
    stepsDone: 1,
  });
  assert.deepEqual(reward.parts, [
    { kind: 'firstTry', count: 7, stars: 14 },
    { kind: 'secondTry', count: 2, stars: 2 },
    { kind: 'boxUp', count: 3, stars: 120 },
    { kind: 'secure', count: 1, stars: 60 },
    { kind: 'block', count: 1, stars: 60 },
    { kind: 'step', count: 1, stars: 40 },
  ]);
  assert.equal(reward.total, 296);
});

test('a session gives 0 stars at least and the cap at most', () => {
  assert.deepEqual(rewardOf({ firstTry: -3, secondTry: Number.NaN }), { total: 0, parts: [] });
  assert.equal(
    rewardOf({ firstTry: 0, secondTry: 0, progress: { boxMoves: 50, newlySecure: 0, securedTopics: 0 } }).total,
    MAX_SESSION_STARS,
  );
});
