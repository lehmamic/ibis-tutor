import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sheetTask } from '../../../../test/fakes/worksheets.ts';
import { sheetSummary } from './sheetResult.ts';

test('a topic is sure only when none of its tasks is wrong; open tasks count for nothing', () => {
  const tasks = [
    sheetTask(1, { topic: 'Familie' }),
    sheetTask(2, { topic: 'Familie' }),
    sheetTask(3, { topic: 'Zahlen' }),
    sheetTask(4, { topic: 'Farben' }),
    sheetTask(5, { topic: 'Farben' }),
  ];
  const summary = sheetSummary({
    tasks,
    check: [
      { n: 1, read: 'a', correct: true },
      { n: 2, read: 'b', correct: false },
      { n: 3, read: 'c', correct: true },
      { n: 4, read: '?', correct: null },
      { n: 5, read: '', correct: null, missing: true },
    ],
  });
  assert.deepEqual(summary, {
    right: 2,
    total: 3,
    unsure: [4, 5],
    missing: [5],
    sure: ['Zahlen'],
    practise: ['Familie'],
  });
});
