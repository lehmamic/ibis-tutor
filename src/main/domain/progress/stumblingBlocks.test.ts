import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Session } from '../kids/types.ts';
import type { JobStatus, MaterialResult } from '../material/types.ts';
import { overcomeBlocks, practiceBlocks, sheetBlocks, stumblingBlocks, topicBlocks } from './stumblingBlocks.ts';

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

const answer = (tag: string, correct: boolean, taskId: string) => ({
  topic: 't',
  level: 1,
  correct,
  attempts: 1,
  tag,
  taskId,
});
const withItems = (subject: string, tasks: ReturnType<typeof answer>[]): Session =>
  ({ ...session(subject, []), tasks }) as Session;

test('practice blocks count only the items that count and keep all of them without a limit', () => {
  const sessions = [
    withItems('fr', [answer('a', false, 't1'), answer('b', false, 't2'), answer('b', false, 't2')]),
    withItems('ma', [answer('c', false, 't1')]),
  ];
  assert.deepEqual(practiceBlocks(sessions, { counts: (id) => id === 't2' }), [{ tag: 'b', n: 2 }]);
  assert.deepEqual(
    practiceBlocks(sessions, {}).map((b) => b.tag),
    ['b', 'a', 'c'],
  );
});

type SheetJob = { status: JobStatus; topicId?: string; result: MaterialResult };
const job = (status: JobStatus, blocks: string[], topicId?: string): SheetJob => ({
  status,
  topicId,
  result: { stumblingBlocks: blocks } as MaterialResult,
});

test('sheet blocks come only from approved jobs that fit, once each, and only while the subject still has them', () => {
  const jobs = [
    job('approved', ['a', 'b'], 'x'),
    job('approved', ['b', 'c'], 'x'),
    job('waiting', ['d'], 'x'),
    job('approved', ['e'], 'y'),
  ];
  assert.deepEqual(sheetBlocks(jobs, { fits: (j) => j.topicId === 'x' }), ['a', 'b', 'c']);
  assert.deepEqual(sheetBlocks(jobs, { fits: (j) => j.topicId === 'x', current: new Set(['b', 'c']) }), ['b', 'c']);
});

test('the blocks of a topic list the sheets first, then the practice tags by count, unique and cut at the limit', () => {
  const sessions = [
    withItems('fr', [
      answer('p1', false, 't1'),
      answer('p2', false, 't1'),
      answer('p2', false, 't1'),
      answer('s1', false, 't1'),
    ]),
    withItems('fr', [answer('other', false, 'elsewhere')]),
  ];
  const blocks = topicBlocks({
    sessions,
    jobs: [job('approved', ['s1', 'gone'], 'x'), job('approved', ['s2'], 'x')],
    fitsJob: (j) => j.topicId === 'x',
    countsItem: (id) => id === 't1',
    subjectBlocks: ['s1', 's2'],
    limit: 3,
  });
  assert.deepEqual(blocks, ['s1', 's2', 'p2']);
});

test('a block is overcome when every item it was wrong on reached the third box; it needs two mistakes with an item', () => {
  const sessions = [
    withItems('fr', [answer('a', false, 't1'), answer('a', false, 't2'), answer('b', false, 't3')]),
    withItems('fr', [answer('c', false, 't4'), answer('c', false, 't5'), answer('d', true, 't6')]),
    withItems('fr', [answer('e', false, 't7')]),
    { ...session('fr', [['e', false]]) },
  ];
  const boxes: Record<string, number> = { t1: 3, t2: 4, t3: 5, t4: 3, t5: 2, t7: 3 };
  assert.deepEqual(
    overcomeBlocks(sessions, (id) => boxes[id]),
    ['a'],
  );
  assert.deepEqual(
    overcomeBlocks(sessions, () => undefined),
    [],
  );
});
