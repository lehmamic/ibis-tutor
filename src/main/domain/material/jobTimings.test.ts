import assert from 'node:assert/strict';
import { test } from 'node:test';

import { expectedDuration, slowAfterMs, timingReport } from './jobTimings.ts';
import type { JobTiming } from './types.ts';

const MINUTE = 60_000;

const timing = (over: Partial<JobTiming> = {}, n = 0): JobTiming => ({
  kind: 'material',
  pages: 1,
  files: 1,
  totalMs: 3 * MINUTE,
  steps: [
    { step: 'starting', ms: 0.5 * MINUTE },
    { step: 'reading', ms: 0.5 * MINUTE },
    { step: 'writing', ms: 2 * MINUTE },
  ],
  outcome: 'read',
  attempts: 1,
  finishedAt: new Date(Date.UTC(2026, 11, 1 + n)).toISOString(),
  ...over,
});

test('without enough past jobs the expectation is a fixed range that grows with the pages', () => {
  const one = expectedDuration('material', 1, []);
  const five = expectedDuration('material', 5, [timing(), timing()]);
  assert.deepEqual(one, { lowMs: 2 * MINUTE, highMs: 4 * MINUTE });
  assert.ok(five.lowMs > one.lowMs && five.highMs > one.highMs);
  assert.equal(slowAfterMs(one), 6 * MINUTE);
});

test('a returned sheet with more photos is expected to take longer, also from past checks', () => {
  const one = expectedDuration('worksheet-check', 1, []);
  const three = expectedDuration('worksheet-check', 3, []);
  assert.deepEqual(one, { lowMs: MINUTE, highMs: 2 * MINUTE });
  assert.deepEqual(three, { lowMs: 2 * MINUTE, highMs: 4 * MINUTE });
  const past = [1, 2, 3].map((n) => timing({ kind: 'worksheet-check', outcome: 'checked', totalMs: MINUTE }, n));
  assert.ok(expectedDuration('worksheet-check', 2, past).lowMs >= 2 * MINUTE - 1);
});

test('with past jobs the expectation comes from their duration per page, only from finished ones of the kind', () => {
  const past = [
    timing({ totalMs: 2 * MINUTE }, 1),
    timing({ totalMs: 4 * MINUTE, pages: 2 }, 2),
    timing({ totalMs: 3 * MINUTE }, 3),
    timing({ totalMs: 30 * MINUTE, outcome: 'failed' }, 4),
    timing({ totalMs: 30 * MINUTE, kind: 'exercises' }, 5),
  ];
  const range = expectedDuration('material', 2, past);
  assert.deepEqual(range, { lowMs: 4 * MINUTE, highMs: 5 * MINUTE });
});

test('the report shows where the time goes and suggests what to try first', () => {
  const few = timingReport([timing()], 4);
  assert.deepEqual([few.count, few.noData, few.suggestions], [1, 4, ['collectMoreData']]);

  const reading = Array.from({ length: 6 }, (_, n) =>
    timing(
      {
        pages: 3,
        totalMs: 9 * MINUTE,
        steps: [
          { step: 'reading', ms: 6 * MINUTE },
          { step: 'checkingMath', ms: 0.5 * MINUTE },
          { step: 'writing', ms: 2.5 * MINUTE },
        ],
      },
      n,
    ),
  );
  const report = timingReport(reading, 0);
  assert.deepEqual(report.perKind, [{ kind: 'material', count: 6, medianMs: 9 * MINUTE, medianPerPageMs: 3 * MINUTE }]);
  assert.deepEqual(report.stepShares[0], { step: 'reading', share: 0.67 });
  assert.deepEqual(report.suggestions, ['parallelPages']);
});

test('a slow maths check or slow writing gets its own suggestion', () => {
  const slow = Array.from({ length: 5 }, (_, n) =>
    timing(
      {
        steps: [
          { step: 'checkingMath', ms: 4 * MINUTE },
          { step: 'writing', ms: 5 * MINUTE },
        ],
      },
      n,
    ),
  );
  assert.deepEqual(timingReport(slow, 0).suggestions, ['mathOnlyWhereNeeded', 'fasterModelOrShorterPrompt']);
});

test('when no step stands out there is no suggestion', () => {
  const even = Array.from({ length: 6 }, (_, n) =>
    timing(
      {
        steps: [
          { step: 'reading', ms: 4.5 * MINUTE },
          { step: 'checkingMath', ms: 2 * MINUTE },
          { step: 'writing', ms: 3.5 * MINUTE },
        ],
      },
      n,
    ),
  );
  assert.deepEqual(timingReport(even, 0).suggestions, []);
});

test('a homework photo takes longer with more pages', () => {
  assert.ok(expectedDuration('photo-reading', 3, []).highMs > expectedDuration('photo-reading', 1, []).highMs);
});
