import assert from 'node:assert/strict';
import { test } from 'node:test';

import { stumblingBlocksGiven, subjectStillUsed } from './subjectUse.ts';

test('a subject is still used by a session or by another job, not by the job that leaves it', () => {
  const jobs = [
    { id: 'job-1', subjectId: 'ma' },
    { id: 'job-2', subjectId: 'fr' },
  ];
  assert.equal(subjectStillUsed(new Set(['de']), jobs, 'de', 'job-1'), true);
  assert.equal(subjectStillUsed(new Set(), jobs, 'fr', 'job-1'), true);
  assert.equal(subjectStillUsed(new Set(), jobs, 'ma', 'job-1'), false);
});

test('only approved other jobs of the subject still give their stumbling blocks', () => {
  const result = (blocks: string[]) => ({ stumblingBlocks: blocks }) as never;
  const jobs = [
    { id: 'job-1', subjectId: 'fr', status: 'approved' as const, result: result(['a']) },
    { id: 'job-2', subjectId: 'fr', status: 'approved' as const, result: result(['b']) },
    { id: 'job-3', subjectId: 'fr', status: 'waiting' as const, result: result(['c']) },
    { id: 'job-4', subjectId: 'ma', status: 'approved' as const, result: result(['d']) },
  ];
  assert.deepEqual([...stumblingBlocksGiven(jobs, 'fr', 'job-1')], ['b']);
});
