import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Session } from '../kids/types.ts';
import { stumblingBlocks } from './stumblingBlocks.ts';

const session = (subject: string, tags: [string, boolean][]): Session =>
  ({
    date: '2026-12-01T08:00:00.000Z',
    subject,
    mode: 'mixed',
    correct: 0,
    total: tags.length,
    stars: 0,
    tasks: tags.map(([tag, correct]) => ({ topic: 't', level: 1, correct, attempts: 1, tag })),
  }) as Session;

test('the stumbling blocks are the three most frequent tags of wrong answers in the subject', () => {
  const sessions = [
    session('fr', [
      ['a', false],
      ['a', false],
      ['b', false],
      ['c', false],
      ['d', true],
    ]),
    session('fr', [
      ['b', false],
      ['e', false],
    ]),
    session('ma', [['x', false]]),
  ];
  assert.deepEqual(
    stumblingBlocks(sessions, 'fr').map((s) => s.tag),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(stumblingBlocks(sessions, 'ma'), [{ tag: 'x', n: 1 }]);
});
