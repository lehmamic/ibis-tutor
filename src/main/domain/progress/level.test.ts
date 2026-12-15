import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  FIRST_LEVEL_STARS,
  LEVEL_STEP_STARS,
  levelFromStars,
  levelOfProfile,
  OLD_STARS_PER_LEVEL,
  oldLevelFromStars,
  starsForLevel,
} from './level.ts';

test('each level needs more stars than the one before', () => {
  assert.deepEqual([1, 2, 3].map(starsForLevel), [
    FIRST_LEVEL_STARS,
    FIRST_LEVEL_STARS + LEVEL_STEP_STARS,
    FIRST_LEVEL_STARS + 2 * LEVEL_STEP_STARS,
  ]);
});

test('the rest counts towards the next level, which needs the stars of the current one', () => {
  assert.deepEqual(levelFromStars(0), { level: 1, rest: 0, next: 180 });
  assert.deepEqual(levelFromStars(179), { level: 1, rest: 179, next: 180 });
  assert.deepEqual(levelFromStars(180), { level: 2, rest: 0, next: 260 });
  assert.deepEqual(levelFromStars(820), { level: 4, rest: 40, next: 420 });
});

test('broken stars count as none', () => {
  assert.deepEqual(levelFromStars(Number.NaN), { level: 1, rest: 0, next: 180 });
  assert.deepEqual(levelFromStars(-50), { level: 1, rest: 0, next: 180 });
});

test('the level never sinks below the floor; stars after the floor fill its bar and lift it', () => {
  const floor = { level: 5, stars: 200 };
  assert.deepEqual(levelFromStars(200, floor), { level: 5, rest: 0, next: 500 });
  assert.deepEqual(levelFromStars(260, floor), { level: 5, rest: 60, next: 500 });
  assert.deepEqual(levelFromStars(200 + 500 + 30, floor), { level: 6, rest: 30, next: 580 });
  assert.deepEqual(levelFromStars(820, { level: 2, stars: 0 }), { level: 4, rest: 220, next: 420 });
  assert.deepEqual(levelFromStars(820, { level: Number.NaN, stars: 0 }), { level: 4, rest: 40, next: 420 });
});

test('stars below the floor stars count as none above the floor', () => {
  assert.deepEqual(levelFromStars(100, { level: 5, stars: 200 }), { level: 5, rest: 0, next: 500 });
});

test('the level in closed form equals adding level by level', () => {
  const byLoop = (stars: number) => {
    let level = 1;
    let rest = stars;
    while (rest >= starsForLevel(level)) rest -= starsForLevel(level++);
    return { level, rest, next: starsForLevel(level) };
  };
  for (let stars = 0; stars <= 50_000; stars++) assert.deepEqual(levelFromStars(stars), byLoop(stars));
});

test('huge or broken stars return at once', () => {
  assert.ok(levelFromStars(1e300).level > 1);
  assert.ok(levelFromStars(Number.POSITIVE_INFINITY).level >= 1);
  assert.ok(levelFromStars(1e300, { level: 3, stars: 0 }).level > 3);
});

test('the old rule gave a level every 400 stars', () => {
  assert.deepEqual([0, 399, 400, 820].map(oldLevelFromStars), [1, 1, 2, 3]);
});

for (const migrated of [2800, 3200, 3600, 4000, 6000])
  test(`with a floor from ${migrated} stars, the level and its bar never go back while stars come in`, () => {
    const floor = { level: oldLevelFromStars(migrated), stars: migrated };
    let before = levelFromStars(migrated, floor);
    assert.ok(before.level >= floor.level);
    for (let stars = migrated + 1; stars <= migrated + 20_000; stars++) {
      const now = levelFromStars(stars, floor);
      assert.ok(
        now.level > before.level || (now.level === before.level && now.rest >= before.rest),
        `${stars} stars: ${JSON.stringify(before)} -> ${JSON.stringify(now)}`,
      );
      before = now;
    }
  });

test('a profile whose floor stars are missing fills the bar from the fewest stars that gave the old floor', () => {
  const floorStars = OLD_STARS_PER_LEVEL * 10;
  for (const broken of [undefined, Number.NaN])
    assert.deepEqual(
      levelOfProfile({ stars: floorStars + 100, levelFloor: 11, levelFloorStars: broken }),
      levelFromStars(floorStars + 100, { level: 11, stars: floorStars }),
    );
  const start = levelOfProfile({ stars: 4400, levelFloor: 11 });
  const later = levelOfProfile({ stars: 4500, levelFloor: 11 });
  assert.equal(later.rest - start.rest, 100);
});
