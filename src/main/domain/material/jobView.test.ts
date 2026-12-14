import assert from 'node:assert/strict';
import { test } from 'node:test';

import { waitingJob } from '../../../../test/fakes/practice.ts';
import { uncheckedTasks } from './jobView.ts';
import type { MaterialResult } from './types.ts';

type ResultTask = MaterialResult['tasks'][number];

const task = (result?: string): ResultTask => ({
  topic: 'Addition',
  level: 1,
  kind: 'number',
  question: ['5 + 3'],
  solutions: ['8'],
  explain: '',
  hint: '',
  ...(result ? { check: { way: 'reverse', result } } : {}),
});

const job = (subjectId: string, subject: string, tasks: ResultTask[]) =>
  waitingJob('job-1', {
    subjectId,
    subject,
    result: { summary: '', kind: 'exercises', words: [], tasks, stumblingBlocks: [], goals: [] },
  });

test('in maths a solution without a check that agrees is unchecked, in other subjects none is', () => {
  const tasks = [task('7'), task('8'), task()];
  assert.deepEqual(uncheckedTasks(job('ma', 'Mathe', tasks)), [0, 2]);
  assert.deepEqual(uncheckedTasks(job('de', 'Deutsch', tasks)), []);
});

test('a task without solutions in a damaged file is unchecked', () => {
  const { solutions: _solutions, ...damaged } = task('8');
  assert.deepEqual(uncheckedTasks(job('ma', 'Mathe', [damaged as ResultTask])), [0]);
});
