import assert from 'node:assert/strict';
import { mock, test, type TestContext } from 'node:test';

import { AgentLimits, FIXED_LOCK_MS } from './AgentLimits.ts';

const NOW = Date.parse('2030-01-01T10:00:00.000Z');
const HOUR_MS = 3_600_000;
const at = (ms: number) => new Date(NOW + ms).toISOString();

function setUp(t: TestContext) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
  t.after(() => mock.timers.reset());
  const limits = new AgentLimits();
  let changes = 0;
  limits.onChange(() => changes++);
  return { limits, changes: () => changes };
}

test('a lock lasts until the reset, and its end is told', (t) => {
  const { limits, changes } = setUp(t);
  assert.equal(limits.lock('claude', at(HOUR_MS)), at(HOUR_MS));
  assert.deepEqual(limits.of('claude'), { level: 'exhausted', resetsAt: at(HOUR_MS) });
  assert.equal(limits.lockedUntil('antigravity'), undefined);
  mock.timers.tick(HOUR_MS - 1);
  assert.equal(limits.lockedUntil('claude'), at(HOUR_MS));
  assert.equal(changes(), 1);
  mock.timers.tick(1);
  assert.equal(limits.lockedUntil('claude'), undefined);
  assert.equal(limits.of('claude'), undefined);
  assert.equal(changes(), 2);
});

test('without a reset, or with one in the past or unreadable, the lock lasts the fixed time', (t) => {
  const { limits } = setUp(t);
  for (const reset of [undefined, at(-HOUR_MS), 'soon'])
    assert.equal(limits.lock('claude', reset), at(FIXED_LOCK_MS), String(reset));
});

test('a lock without a reset does not shorten a known one, a new reset replaces it', (t) => {
  const { limits, changes } = setUp(t);
  limits.lock('claude', at(HOUR_MS));
  assert.equal(limits.lock('claude'), at(HOUR_MS));
  assert.equal(limits.lockedUntil('claude'), at(HOUR_MS));
  assert.equal(changes(), 1);
  assert.equal(limits.lock('claude', at(HOUR_MS / 2)), at(HOUR_MS / 2));
  limits.lock('claude', at(1000));
  assert.equal(limits.lock('claude'), at(FIXED_LOCK_MS));
});

test('a later reset extends a lock; an earlier one, or one without a lock, changes nothing', (t) => {
  const { limits } = setUp(t);
  limits.extend('claude', at(HOUR_MS));
  assert.equal(limits.of('claude'), undefined);
  limits.lock('claude');
  limits.extend('claude', at(1000));
  assert.equal(limits.lockedUntil('claude'), at(FIXED_LOCK_MS));
  limits.extend('claude', at(HOUR_MS));
  mock.timers.tick(FIXED_LOCK_MS);
  assert.equal(limits.lockedUntil('claude'), at(HOUR_MS));
});

test('a reset further away than a timer can count still ends on time', (t) => {
  const { limits } = setUp(t);
  const days = 40 * 24 * HOUR_MS;
  limits.lock('claude', at(days));
  mock.timers.tick(2 ** 31);
  assert.ok(limits.lockedUntil('claude'));
  mock.timers.tick(days - 2 ** 31);
  assert.equal(limits.lockedUntil('claude'), undefined);
});

test('a warning locks nothing, does not weaken a lock and is told once', (t) => {
  const { limits, changes } = setUp(t);
  limits.warn('claude', at(HOUR_MS));
  limits.warn('claude', at(HOUR_MS));
  assert.deepEqual(limits.of('claude'), { level: 'warning', resetsAt: at(HOUR_MS) });
  assert.equal(limits.lockedUntil('claude'), undefined);
  assert.equal(changes(), 1);
  limits.lock('claude', at(HOUR_MS));
  limits.warn('claude', at(HOUR_MS));
  assert.equal(limits.of('claude')?.level, 'exhausted');
});

test('clear opens the agent at once', (t) => {
  const { limits, changes } = setUp(t);
  limits.lock('claude');
  limits.clear('claude');
  limits.clear('claude');
  assert.equal(limits.lockedUntil('claude'), undefined);
  assert.equal(changes(), 2);
});
