import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ALL_RIGHT_BADGE,
  dayBefore,
  Progress,
  type ProgressProps,
  REMEMBERED_SESSIONS,
  WEEK_BADGE,
} from './Progress.ts';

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

test('a session brings 0 to 500 stars', () => {
  const p = fresh({ stars: 100 });
  p.record(session(-50), '2026-12-07');
  assert.equal(p.state.stars, 100);
  p.record(session(Number.NaN), '2026-12-07');
  assert.equal(p.state.stars, 100);
  p.record(session('lots'), '2026-12-07');
  assert.equal(p.state.stars, 100);
  p.record(session(9999), '2026-12-07');
  assert.equal(p.state.stars, 600);
  p.record(session(23), '2026-12-07');
  assert.equal(p.state.stars, 623);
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
