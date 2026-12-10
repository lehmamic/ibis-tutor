import assert from 'node:assert/strict';
import { test } from 'node:test';

import { daySummary } from './daySummary.ts';

const step = (date: string, minutes: number, status: 'open' | 'done' | 'skipped' = 'open') => ({
  date,
  minutes,
  status,
});

test('each day adds up the minutes of its steps and leaves skipped steps out', () => {
  const days = daySummary(
    [step('2026-12-01', 10), step('2026-12-01', 15, 'done'), step('2026-12-01', 30, 'skipped'), step('2026-12-09', 5)],
    ['2026-12-01', '2026-12-02'],
  );
  assert.deepEqual(
    days.map((d) => [d.date, d.minutes, d.steps.length]),
    [
      ['2026-12-01', 25, 2],
      ['2026-12-02', 0, 0],
    ],
  );
});
