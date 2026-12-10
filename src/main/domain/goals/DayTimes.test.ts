import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DayTimes } from './DayTimes.ts';

const TODAY = '2026-12-07';

test('day times keep only today and later, rounded and within the daily maximum', () => {
  const days = DayTimes.restore('kim', { '2026-12-01': 20, '2026-12-08': 10 });
  const saved = days.set(
    { '2026-12-06': 15, [TODAY]: 99, '2026-12-09': 12.6, '2026-12-10': -5, 'not-a-date': 10, '2026-12-11': 'x' },
    TODAY,
    40,
  );
  assert.deepEqual(saved, { '2026-12-07': 40, '2026-12-08': 10, '2026-12-09': 13, '2026-12-10': 0 });
  assert.deepEqual(days.toFiles().days, saved);
  assert.deepEqual(days.takeEvents(), []);
});

test('a broken days file gives no day times', () => {
  assert.deepEqual(DayTimes.restore('kim', null).days, {});
});
