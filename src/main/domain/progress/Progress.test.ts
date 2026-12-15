import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ALL_RIGHT_BADGE, BLOCK_BADGE, EXAM_BADGE, TOPIC_BADGE, WEEK_BADGE, WORDS_BADGE } from './badges.ts';
import { dayBefore, Progress, type ProgressProps, REMEMBERED_SESSIONS } from './Progress.ts';
import { MAX_SESSION_STARS } from './rewards.ts';

const fresh = (over = {}) =>
  Progress.restore<ProgressProps>('kim', {
    stars: 0,
    streak: 0,
    lastDay: null as string | null,
    badges: [] as string[],
    ...over,
  });

const session = (stars: unknown, correct = 1, total = 2) => ({ stars, correct, total });

test('the day before crosses months and years', () => {
  assert.equal(dayBefore('2026-12-01'), '2026-11-30');
  assert.equal(dayBefore('2027-01-01'), '2026-12-31');
  assert.equal(dayBefore('2028-03-01'), '2028-02-29');
});

test('the streak: the same day keeps it, the next day adds one, a gap starts again', () => {
  const p = fresh();
  p.record(session(10), '2026-12-07');
  assert.deepEqual([p.state.streak, p.state.lastDay], [1, '2026-12-07']);
  p.record(session(10), '2026-12-07');
  assert.equal(p.state.streak, 1);
  p.record(session(10), '2026-12-08');
  assert.equal(p.state.streak, 2);
  p.record(session(10), '2026-12-11');
  assert.equal(p.state.streak, 1);
});

test('a session brings 0 stars at least and the cap at most', () => {
  const p = fresh({ stars: 100 });
  p.record(session(-50), '2026-12-07');
  assert.equal(p.state.stars, 100);
  p.record(session(Number.NaN), '2026-12-07');
  assert.equal(p.state.stars, 100);
  p.record(session('lots'), '2026-12-07');
  assert.equal(p.state.stars, 100);
  p.record(session(9999), '2026-12-07');
  assert.equal(p.state.stars, 100 + MAX_SESSION_STARS);
  p.record(session(23), '2026-12-07');
  assert.equal(p.state.stars, 123 + MAX_SESSION_STARS);
});

test('the week badge comes once, after 7 days in a row', () => {
  const p = fresh({ streak: 5, lastDay: '2026-12-05' });
  p.record(session(1), '2026-12-06');
  assert.ok(!p.state.badges.includes(WEEK_BADGE));
  p.record(session(1), '2026-12-07');
  p.record(session(1), '2026-12-08');
  assert.deepEqual(
    p.state.badges.filter((b) => b === WEEK_BADGE),
    [WEEK_BADGE],
  );
});

test('«Alles richtig» only for a session with every task right and at least one task', () => {
  const p = fresh();
  p.record(session(0, 0, 0), '2026-12-07');
  assert.deepEqual(p.state.badges, []);
  p.record(session(15, 1, 2), '2026-12-07');
  assert.deepEqual(p.state.badges, []);
  p.record(session(30, 2, 2), '2026-12-07');
  p.record(session(30, 2, 2), '2026-12-07');
  assert.deepEqual(p.state.badges, [ALL_RIGHT_BADGE]);
});

test('a profile without badges (an older file) gets them', () => {
  const p = Progress.restore('kim', { stars: 0, streak: 0, lastDay: null, badges: undefined as unknown as string[] });
  p.record(session(15, 1, 1), '2026-12-07');
  assert.deepEqual(p.state.badges, [ALL_RIGHT_BADGE]);
});

test('a session with an id is counted once, however often it is recorded', () => {
  const p = fresh();
  p.record(session(15), '2026-12-07', 'run-1');
  p.record(session(15), '2026-12-07', 'run-1');
  assert.equal(p.state.stars, 15);
  assert.ok(p.hasCounted('run-1'));
  p.record(session(15), '2026-12-07');
  p.record(session(15), '2026-12-07');
  assert.equal(p.state.stars, 45, 'without an id every record counts');
});

test('progress remembers only the last sessions it counted', () => {
  const p = fresh();
  for (let i = 0; i <= REMEMBERED_SESSIONS; i++) p.record(session(1), '2026-12-07', `run-${i}`);
  assert.equal(p.state.countedSessions?.length, REMEMBERED_SESSIONS);
  assert.ok(!p.hasCounted('run-0'));
  assert.ok(p.hasCounted(`run-${REMEMBERED_SESSIONS}`));
});

test('a profile without counted sessions (an older file) starts the list', () => {
  const p = fresh({ countedSessions: 'broken' as unknown as string[] });
  assert.ok(!p.hasCounted('run-1'));
  p.record(session(15), '2026-12-07', 'run-1');
  assert.deepEqual(p.state.countedSessions, ['run-1']);
});

test('learning badges come once each: secure words, a secured topic, a block beaten, an exam prepared', () => {
  const p = fresh();
  p.record(session(1), '2026-12-07', undefined, { secureWords: 9, securedTopics: [], overcomeBlocks: [] });
  assert.deepEqual(p.state.badges, []);
  p.record(session(1), '2026-12-07', undefined, {
    secureWords: 10,
    securedTopics: ['tp-a'],
    overcomeBlocks: ['Zehnerübergang'],
    examPrepared: true,
  });
  p.record(session(1), '2026-12-07', undefined, {
    secureWords: 12,
    securedTopics: ['tp-a'],
    overcomeBlocks: ['Brüche'],
    examPrepared: true,
  });
  assert.deepEqual(p.state.badges, [WORDS_BADGE, TOPIC_BADGE, BLOCK_BADGE, EXAM_BADGE]);
  assert.deepEqual(p.state.overcomeBlocks, ['Zehnerübergang', 'Brüche']);
  assert.deepEqual(p.state.securedTopics, ['tp-a']);
});

test('a topic secured before pays no more, and an older profile without secured topics starts the list', () => {
  const p = fresh({ securedTopics: 'broken' as unknown as string[] });
  assert.deepEqual(p.firstSecured(['tp-a', 'tp-a', 'tp-b']), ['tp-a', 'tp-b']);
  p.record(session(1), '2026-12-07', undefined, { securedTopics: ['tp-a'] });
  assert.deepEqual(p.firstSecured(['tp-a', 'tp-b']), ['tp-b']);
  assert.deepEqual(p.state.securedTopics, ['tp-a']);
});

test('a block beaten before counts no more, and an older profile without blocks starts the list', () => {
  const p = fresh({ overcomeBlocks: 'broken' as unknown as string[] });
  assert.deepEqual(p.overcome(['a', 'a', 'b']), ['a', 'b']);
  p.record(session(1), '2026-12-07', undefined, { overcomeBlocks: ['a'] });
  assert.deepEqual(p.overcome(['a', 'b']), ['b']);
});

test('the level comes from the stars and never sinks below the floor', () => {
  assert.deepEqual(fresh({ stars: 820 }).level, { level: 4, rest: 40, next: 420 });
  assert.equal(fresh({ stars: 820, levelFloor: 6 }).level.level, 6);
});

test('stars won after the floor was set fill the bar from the floor', () => {
  assert.deepEqual(fresh({ stars: 8100, levelFloor: 21, levelFloorStars: 8000 }).level, {
    level: 21,
    rest: 100,
    next: 1780,
  });
  assert.deepEqual(fresh({ stars: 8100, levelFloor: 21 }).level, { level: 21, rest: 100, next: 1780 });
});
